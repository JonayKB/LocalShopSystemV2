package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.DailyReportDto;
import es.jonay.kb.shopsystem.api.dto.ItemDto;
import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.api.dto.TradeDto;
import es.jonay.kb.shopsystem.api.dto.TradeLineDto;
import es.jonay.kb.shopsystem.api.exceptions.ConflictException;
import es.jonay.kb.shopsystem.api.exceptions.PriceChangedException;
import es.jonay.kb.shopsystem.api.mappers.TradeMapper;
import es.jonay.kb.shopsystem.model.entities.BillingRecord;
import es.jonay.kb.shopsystem.model.entities.BillingRecordType;
import es.jonay.kb.shopsystem.model.entities.Category;
import es.jonay.kb.shopsystem.model.entities.InvoiceCounter;
import es.jonay.kb.shopsystem.model.entities.Item;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import es.jonay.kb.shopsystem.model.entities.PriceTier;
import es.jonay.kb.shopsystem.model.entities.StockMovement;
import es.jonay.kb.shopsystem.model.entities.StockMovementType;
import es.jonay.kb.shopsystem.model.entities.Trade;
import es.jonay.kb.shopsystem.model.entities.TradeLine;
import es.jonay.kb.shopsystem.model.entities.TradeStatus;
import es.jonay.kb.shopsystem.model.repository.IBillingRecordRepository;
import es.jonay.kb.shopsystem.model.repository.ICategoryRepository;
import es.jonay.kb.shopsystem.model.repository.IInvoiceCounterRepository;
import es.jonay.kb.shopsystem.model.repository.IItemRepository;
import es.jonay.kb.shopsystem.model.repository.IStockMovementRepository;
import es.jonay.kb.shopsystem.model.repository.ITradeRepository;
import es.jonay.kb.shopsystem.verifactu.BillingRecordService;
import es.jonay.kb.shopsystem.verifactu.VerifactuProperties;
import es.jonay.kb.shopsystem.verifactu.VerifactuQr;

@Service
public class TradeService {
    private static final int MAX_QUANTITY = 10_000;
    private static final java.util.regex.Pattern TICKET_NUMBER = java.util.regex.Pattern.compile("([A-Za-z]+)-0*(\\d{1,18})");

    private final ITradeRepository tradeRepository;
    private final ICategoryRepository categoryRepository;
    private final IInvoiceCounterRepository counterRepository;
    private final InventoryService inventory;
    private final IItemRepository itemRepository;
    private final TradeMapper tradeMapper;
    private final BillingRecordService billingRecordService;
    private final IBillingRecordRepository billingRecordRepository;
    private final VerifactuProperties verifactuProperties;
    private final IStockMovementRepository stockMovements;
    private final CashService cash;

    /** Serie de las facturas simplificadas (tickets). */
    @Value("${shop.invoice.series:T}")
    private String invoiceSeries;

    /** Serie de las devoluciones: las facturas rectificativas llevan numeración propia. */
    @Value("${shop.invoice.refund-series:R}")
    private String refundSeries;

    @Value("${shop.timezone:Atlantic/Canary}")
    private String timezone;

    /**
     * Tipo de IGIC (%) por defecto si la categoría no tiene uno propio.
     * Confirma los tipos reales de cada categoría con tu gestoría.
     */
    @Value("${shop.tax.default-igic-rate:7.00}")
    private BigDecimal defaultIgicRate;

    public TradeService(BillingRecordService billingRecordService, IBillingRecordRepository billingRecordRepository, VerifactuProperties verifactuProperties, TradeMapper tradeMapper, ICategoryRepository categoryRepository, ITradeRepository tradeRepository, IInvoiceCounterRepository counterRepository, InventoryService inventory, IItemRepository itemRepository, IStockMovementRepository stockMovements, CashService cash) {
        this.billingRecordService = billingRecordService;
        this.billingRecordRepository = billingRecordRepository;
        this.verifactuProperties = verifactuProperties;
        this.tradeMapper = tradeMapper;
        this.categoryRepository = categoryRepository;
        this.tradeRepository = tradeRepository;
        this.counterRepository = counterRepository;
        this.inventory = inventory;
        this.itemRepository = itemRepository;
        this.stockMovements = stockMovements;
        this.cash = cash;
    }

    @Transactional(readOnly = true)
    public List<TradeDto> findAll() {
        List<Trade> trades = tradeRepository.findAll();
        List<TradeDto> result = new ArrayList<>();
        for (Trade trade : trades) {
            result.add(tradeMapper.toTradeDto(trade));
        }
        enrich(result);
        return result;
    }

    @Transactional(readOnly = true)
    public Optional<TradeDto> findById(Long id) {
        Optional<Trade> trade = tradeRepository.findById(id);
        Optional<TradeDto> dto = trade.map(tradeMapper::toTradeDto);
        dto.ifPresent(d -> {
            enrich(List.of(d));
            enrichRefunds(List.of(d));
        });
        return dto;
    }

    /**
     * Emite una venta nueva. Siempre pasa por {@link #saveList(List, PaymentMethod)}: la fecha,
     * el número y los importes los fija el servidor, nunca el cliente.
     */
    @Transactional
    public TradeDto save(TradeDto tradeDto) {
        return saveList(tradeDto.getItems(), PaymentMethod.parse(tradeDto.getPaymentMethod()));
    }

    /**
     * Emite una factura simplificada: agrupa los productos en líneas, congela
     * precio e IGIC, descuenta stock y asigna el siguiente número de la serie.
     * Todo en una única transacción: si algo falla, no se consume número.
     */
    @Transactional
    public TradeDto saveList(List<ItemDto> items, PaymentMethod paymentMethod) {
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("La venta no tiene productos");
        }
        // Formato antiguo (un elemento por unidad): se agrupa por producto en el orden de entrada.
        Map<Long, Integer> quantities = new LinkedHashMap<>();
        for (ItemDto itemDto : items) {
            if (itemDto == null || itemDto.getId() == null) {
                throw new IllegalArgumentException("Hay un producto sin código en la venta");
            }
            quantities.merge(itemDto.getId(), 1, Integer::sum);
        }
        return sell(quantities.entrySet().stream()
                .map(e -> new SaleRequest.Line(e.getKey(), e.getValue(), null, null, null, null)).toList(), paymentMethod);
    }

    /** Venta con líneas {producto, cantidad}. Las líneas repetidas de un mismo producto se suman. */
    @Transactional
    public TradeDto sell(List<SaleRequest.Line> lines, PaymentMethod paymentMethod) {
        return sell(new SaleRequest(null, lines, null, false, null, null), paymentMethod);
    }

    /**
     * Venta desde la caja, con precio por cantidad, descuentos e importes libres. Si la petición
     * lleva un requestId que ya se guardó, no crea otra venta: devuelve aquella con
     * {@code replayed = true}.
     */
    @Transactional
    public TradeDto sell(SaleRequest request, PaymentMethod paymentMethod) {
        List<Draft> drafts = drafts(request.lines());
        PaymentMethod method = paymentMethod != null ? paymentMethod : PaymentMethod.CASH;
        ClientRequest client = ClientRequest.of(request, method);

        InvoiceCounter counter = lockCounter(invoiceSeries);
        // Después de bloquear el contador: si la primera petición aún se está guardando, se espera
        // a que termine y aquí ya se ve su venta.
        Optional<TradeDto> already = findReplayed(client);
        if (already.isPresent()) {
            return already.get();
        }
        Long cashSession = cash.currentSessionId();

        // Bloquea los productos en orden de id (evita bloqueos cruzados con otras operaciones).
        Map<Long, Integer> quantities = new java.util.TreeMap<>();
        for (Draft d : drafts) {
            if (d.itemId != null) {
                quantities.merge(d.itemId, d.quantity, Integer::sum);
            }
        }
        Map<Long, Item> locked = new HashMap<>();
        for (Long id : quantities.keySet()) {
            locked.put(id, inventory.lock(id));
        }

        for (Draft d : drafts) {
            fill(d, d.itemId == null ? null : locked.get(d.itemId), d.itemId == null ? 0 : quantities.get(d.itemId));
        }
        applyDiscounts(drafts, request.discount());

        Trade trade = new Trade();
        for (Draft d : drafts) {
            trade.addLine(d.toLine());
        }
        sumTotals(trade);
        if (request.expectedTotal() != null && request.expectedTotal().compareTo(trade.getTotal()) != 0) {
            throw new PriceChangedException("Algún precio ha cambiado: el total es " + CashService.euros(trade.getTotal())
                    + ", no " + CashService.euros(request.expectedTotal()) + ". Revísalo antes de cobrar.");
        }
        trade.setPaymentMethod(method);
        trade.setCashSessionId(cashSession);
        trade.setClientRequest(client.id(), client.hash());

        Trade saved = issue(trade, counter);
        String ref = "Venta " + BillingRecordService.invoiceNumber(saved.getSeries(), saved.getNumber());
        for (TradeLine line : saved.getLines()) {
            if (line.getItemId() != null) {
                inventory.apply(locked.get(line.getItemId()), StockMovementType.SALE, -line.getQuantity(),
                        line.getUnitCost(), saved.getId(), ref);
            }
        }
        return toEnrichedDto(saved);
    }

    // ------------------------------------------------------------------ cálculo de una venta

    /** Línea de venta en preparación. */
    private static final class Draft {
        Long itemId;
        int quantity;
        String description;
        BigDecimal unitPrice;
        Long categoryId;
        SaleRequest.Discount requested;

        Category category;
        BigDecimal listPrice;
        BigDecimal unitCost;
        BigDecimal taxRate;
        BigDecimal discount;

        BigDecimal gross() {
            return unitPrice.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal net() {
            return gross().subtract(discount);
        }

        TradeLine toLine() {
            TradeLine line = new TradeLine();
            line.setItemId(itemId);
            line.setDescription(description);
            line.setQuantity(quantity);
            line.setListPrice(listPrice);
            line.setUnitPrice(unitPrice);
            line.setDiscount(discount);
            line.setTaxRate(taxRate);
            line.setLineTotal(net());
            line.setTaxBase(SalePricing.taxBase(net(), taxRate));
            line.setTaxAmount(line.getLineTotal().subtract(line.getTaxBase()));
            line.setUnitCost(unitCost);
            if (category != null) {
                line.setCategoryId(category.getId());
                line.setCategoryName(category.getName());
            }
            return line;
        }
    }

    private static List<Draft> drafts(List<SaleRequest.Line> lines) {
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("La venta no tiene productos");
        }
        List<Draft> drafts = new ArrayList<>();
        Map<Long, Draft> plain = new HashMap<>();
        for (SaleRequest.Line l : lines) {
            if (l == null || (l.itemId() == null && l.unitPrice() == null)) {
                throw new IllegalArgumentException("Hay un producto sin código en la venta");
            }
            if (l.quantity() == null || l.quantity() <= 0 || l.quantity() > MAX_QUANTITY) {
                throw new IllegalArgumentException("Cantidad no válida para "
                        + (l.itemId() != null ? "el producto " + l.itemId() : "el importe libre"));
            }
            boolean mergeable = l.itemId() != null && l.discount() == null;
            Draft same = mergeable ? plain.get(l.itemId()) : null;
            if (same != null) {
                same.quantity += l.quantity();
                continue;
            }
            Draft d = new Draft();
            d.itemId = l.itemId();
            d.quantity = l.quantity();
            d.requested = l.discount();
            if (l.itemId() == null) {
                d.description = CashService.text(l.description(), 255);
                d.unitPrice = l.unitPrice();
                d.categoryId = l.categoryId();
            }
            drafts.add(d);
            if (mergeable) {
                plain.put(l.itemId(), d);
            }
        }
        return drafts;
    }

    /** Precio, IGIC y coste de una línea. {@code itemQuantity}: unidades del producto en toda la venta. */
    private void fill(Draft d, Item item, int itemQuantity) {
        if (item == null) {
            d.unitPrice = PricingService.money(d.unitPrice, "El importe");
            if (d.unitPrice.signum() == 0) {
                throw new IllegalArgumentException("El importe libre debe ser mayor que 0");
            }
            d.listPrice = d.unitPrice;
            d.discount = BigDecimal.ZERO.setScale(2);
            if (d.description == null) {
                d.description = "Varios";
            }
            if (d.categoryId != null) {
                d.category = categoryRepository.findById(d.categoryId)
                        .orElseThrow(() -> new IllegalArgumentException("La categoría " + d.categoryId + " no existe"));
            }
        } else {
            d.description = item.getName();
            d.category = item.getCategory();
            d.unitCost = item.getCost() != null && item.getCost().signum() > 0 ? item.getCost() : null;
            d.listPrice = currentPrice(item);
            // Un producto repartido en varias líneas (con descuentos distintos) alcanza el precio por
            // cantidad con la suma; los packs solo se aplican si va en una sola línea.
            boolean single = d.quantity == itemQuantity;
            List<PriceTier> tiers = single ? item.getPriceTiers()
                    : item.getPriceTiers().stream().filter(t -> t.kind() == PriceTier.Kind.UNIT).toList();
            SalePricing.Priced priced = SalePricing.price(d.listPrice, tiers, itemQuantity);
            d.unitPrice = priced.unitPrice();
            d.discount = priced.discount();
        }
        d.taxRate = igicRateOf(d.category);
    }

    private static void applyDiscounts(List<Draft> drafts, SaleRequest.Discount whole) {
        for (Draft d : drafts) {
            d.discount = d.discount.add(SalePricing.discount(d.requested, d.net(), "\"" + d.description + "\""));
        }
        List<BigDecimal> amounts = drafts.stream().map(Draft::net).toList();
        BigDecimal subtotal = amounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal amount = SalePricing.discount(whole, subtotal, "la venta");
        if (amount.signum() > 0) {
            List<BigDecimal> parts = SalePricing.prorate(amount, amounts);
            for (int i = 0; i < drafts.size(); i++) {
                drafts.get(i).discount = drafts.get(i).discount.add(parts.get(i));
            }
        }
    }

    // ------------------------------------------------------------------ piezas comunes con las devoluciones

    InvoiceCounter lockCounter(String series) {
        counterRepository.lockOrCreate(series);
        return counterRepository.findBySeriesForUpdate(series).orElseThrow();
    }

    /**
     * Venta (o devolución) ya guardada con este identificador. Si se guardó con otro contenido, avisa:
     * quien cobra cambió la cesta creyendo que la primera no se había guardado.
     */
    Optional<TradeDto> findReplayed(ClientRequest client) {
        if (!client.present()) {
            return Optional.empty();
        }
        return tradeRepository.findByClientRequestId(client.id()).map(t -> {
            if (!client.hash().equals(t.getClientRequestHash())) {
                throw new ConflictException((t.isRefund() ? "La devolución anterior" : "La venta anterior")
                        + " sí se guardó: " + TradeMapper.invoiceNumber(t) + ", " + CashService.euros(t.getTotal())
                        + ". Lo que hay ahora es distinto y no se ha guardado.");
            }
            TradeDto dto = toEnrichedDto(t);
            dto.setReplayed(true);
            return dto;
        });
    }

    static void sumTotals(Trade trade) {
        BigDecimal base = BigDecimal.ZERO;
        BigDecimal tax = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal discount = BigDecimal.ZERO;
        for (TradeLine l : trade.getLines()) {
            base = base.add(l.getTaxBase());
            tax = tax.add(l.getTaxAmount());
            total = total.add(l.getLineTotal());
            discount = discount.add(l.getDiscount());
        }
        trade.setTotalBase(base);
        trade.setTotalTax(tax);
        trade.setTotal(total);
        trade.setDiscountTotal(discount);
    }

    /** Numera y guarda el documento, con su registro de facturación en la misma transacción. */
    Trade issue(Trade trade, InvoiceCounter counter) {
        trade.setDate(new Date());
        trade.setSeries(counter.getSeries());
        trade.setNumber(counter.next());
        trade.setStatus(TradeStatus.ISSUED);
        counterRepository.save(counter);
        Trade saved = tradeRepository.save(trade);
        // Registro de alta VERI*FACTU en la MISMA transacción: si falla, la venta no se emite
        // y no se consume número. (No hace nada si verifactu.enabled=false.)
        billingRecordService.createAlta(saved);
        return saved;
    }

    TradeDto toEnrichedDto(Trade trade) {
        TradeDto dto = tradeMapper.toTradeDto(trade);
        enrich(List.of(dto));
        enrichRefunds(List.of(dto));
        return dto;
    }

    /** Añade a cada venta lo que ya se ha devuelto de ella. */
    private void enrichRefunds(List<TradeDto> dtos) {
        List<Long> ids = dtos.stream().filter(d -> d.getRefundOfId() == null).map(TradeDto::getId).toList();
        if (ids.isEmpty()) {
            return;
        }
        Map<Long, Object[]> byLine = new HashMap<>();
        for (Object[] r : tradeRepository.refundedByLine(ids)) {
            byLine.put((Long) r[0], r);
        }
        for (TradeDto d : dtos) {
            BigDecimal refunded = BigDecimal.ZERO.setScale(2);
            for (TradeLineDto l : d.getLines()) {
                Object[] r = byLine.get(l.getId());
                if (r != null) {
                    l.setRefundedQuantity(-((Number) r[1]).intValue());
                    l.setRefundedTotal(((BigDecimal) r[2]).negate());
                    refunded = refunded.add(l.getRefundedTotal());
                }
            }
            d.setRefundedTotal(refunded);
        }
    }

    /**
     * Anula una venta (no la borra): conserva el registro, marca el estado y
     * devuelve el stock y genera el registro de anulación de VERI*FACTU (misma
     * transacción).
     */
    @Transactional
    public TradeDto cancel(Long id, String reason) {
        Trade trade = tradeRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new NoSuchElementException("Venta no encontrada: " + id));
        if (trade.getStatus() == TradeStatus.CANCELLED) {
            return toEnrichedDto(trade);
        }
        if (tradeRepository.existsByRefundOfIdAndStatus(id, TradeStatus.ISSUED)) {
            throw new ConflictException("Esta venta tiene productos devueltos. Anula antes su devolución, "
                    + "o devuelve también el resto en vez de anularla.");
        }
        trade.setCancelSessionId(cash.currentSessionId());
        trade.setStatus(TradeStatus.CANCELLED);
        trade.setCancelledAt(new Date());
        trade.setCancellationReason(reason == null || reason.isBlank() ? null : reason.trim());
        // Devuelve el stock según las líneas (ventas antiguas sin líneas: según sus productos).
        Map<Long, Integer> toReturn = new java.util.TreeMap<>();
        if (trade.isRefund()) {
            // Se deshace lo que movió la devolución (nada si el producto no volvió a la venta).
            for (StockMovement m : stockMovements.findByTradeId(trade.getId())) {
                toReturn.merge(m.getItemId(), -m.getQuantity(), Integer::sum);
            }
        } else if (trade.getLines() != null && !trade.getLines().isEmpty()) {
            for (TradeLine l : trade.getLines()) {
                if (l.getItemId() != null) {
                    toReturn.merge(l.getItemId(), l.getQuantity(), Integer::sum);
                }
            }
        } else {
            for (Item item : trade.getItems()) {
                toReturn.merge(item.getId(), 1, Integer::sum);
            }
        }
        StockMovementType type = trade.isRefund() ? StockMovementType.SALE_RETURN_CANCEL : StockMovementType.SALE_CANCEL;
        String ref = (trade.isRefund() ? "Anulación de la devolución " : "Anulación de la venta ") + (trade.getSeries() != null && trade.getNumber() != null
                ? BillingRecordService.invoiceNumber(trade.getSeries(), trade.getNumber())
                : String.valueOf(trade.getId()));
        for (Map.Entry<Long, Integer> e : toReturn.entrySet()) {
            if (!itemRepository.existsById(e.getKey())) {
                continue; // producto borrado después de la venta: no hay stock que devolver
            }
            inventory.apply(inventory.lock(e.getKey()), type, e.getValue(), null,
                    trade.getId(), ref);
        }
        Trade saved = tradeRepository.save(trade);
        billingRecordService.createAnulacion(saved);
        return toEnrichedDto(saved);
    }

    @Transactional(readOnly = true)
    public List<TradeDto> findTradesInRange(LocalDateTime startDate, LocalDateTime endDate) {

        // Ensure that the time range is correctly defined
        if (startDate == null) {
            startDate = LocalDateTime.of(LocalDateTime.now().toLocalDate(), LocalTime.MIDNIGHT);
        }

        if (endDate == null) {
            endDate = LocalDateTime.of(LocalDateTime.now().toLocalDate(), LocalTime.MAX);
        }
        List<TradeDto> tradesDtoList = new ArrayList<>();
        // Solo ventas emitidas: las anuladas no cuentan en caja ni en informes.
        for (Trade trade : tradeRepository.findAllTradesInRange(startDate, endDate)) {
            tradesDtoList.add(tradeMapper.toTradeDto(trade));
        }
        enrich(tradesDtoList);
        return tradesDtoList;
    }

    /** Incluye también las anuladas, para que se vean (marcadas) en el panel. */
    @Transactional(readOnly = true)
    public Page<TradeDto> getPage(int page, int size) {
        Page<Trade> trades = tradeRepository.findAll(PageRequest.of(page, size).withSort(Sort.by("date").descending()));
        Page<TradeDto> dtos = trades.map(tradeMapper::toTradeDto);
        enrich(dtos.getContent());
        enrichRefunds(dtos.getContent());
        return dtos;
    }

    /**
     * Buscador de ventas (también anuladas y devoluciones), de la más reciente a la más antigua.
     *
     * @param q número de ticket ("T-000123" o "123"), código de barras o parte del nombre de un producto
     */
    @Transactional(readOnly = true)
    public Page<TradeDto> search(LocalDate from, LocalDate to, String q, int page, int size) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new IllegalArgumentException("La fecha de inicio es posterior a la de fin");
        }
        String text = CashService.text(q, 100);
        String series = null;
        Long number = null;
        if (text != null) {
            java.util.regex.Matcher ticket = TICKET_NUMBER.matcher(text);
            if (ticket.matches() && (ticket.group(1).equalsIgnoreCase(invoiceSeries)
                    || ticket.group(1).equalsIgnoreCase(refundSeries))) {
                series = ticket.group(1).toUpperCase();
                number = Long.valueOf(ticket.group(2));
            } else if (text.matches("\\d{1,18}")) {
                number = Long.valueOf(text);
            }
        }
        // % y _ son comodines de LIKE: aquí se buscan tal cual.
        String like = text == null ? null : "%" + text.replaceAll("([!%_])", "!$1") + "%";
        java.time.ZoneId zone = java.time.ZoneId.of(timezone);
        Page<Trade> trades = tradeRepository.search(
                from == null ? null : Date.from(from.atStartOfDay(zone).toInstant()),
                to == null ? null : Date.from(to.plusDays(1).atStartOfDay(zone).toInstant()), like, series, number,
                PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 100)),
                        Sort.by("date").descending().and(Sort.by("id").descending())));
        Page<TradeDto> dtos = trades.map(tradeMapper::toTradeDto);
        enrich(dtos.getContent());
        enrichRefunds(dtos.getContent());
        return dtos;
    }

    /**
     * Resumen de lo vendido en un día: todos los productos con unidades e importe, y
     * los mismos agrupados por categoría. Solo ventas emitidas (las anuladas no cuentan).
     */
    @Transactional(readOnly = true)
    public DailyReportDto dailyReport(LocalDate day) {
        LocalDate d = day != null ? day : LocalDate.now();
        List<Trade> trades = tradeRepository.findAllTradesInRange(d.atStartOfDay(), d.plusDays(1).atStartOfDay());

        // clave = id de producto (o descripción si no tiene); guarda nombre, unidades, importe y categoría.
        // Todo sale de las líneas congeladas: sin consultas extra por producto.
        Map<String, Object[]> byItem = new LinkedHashMap<>();
        BigDecimal cashTotal = BigDecimal.ZERO;
        BigDecimal cardTotal = BigDecimal.ZERO;
        int cashCount = 0;
        int cardCount = 0;
        int refundCount = 0;
        BigDecimal refundTotal = BigDecimal.ZERO;
        for (Trade trade : trades) {
            BigDecimal tradeTotal = BigDecimal.ZERO;
            for (TradeLine l : trade.getLines()) {
                String key = l.getItemId() != null ? "id:" + l.getItemId() : "name:" + l.getDescription();
                String category = l.getCategoryName() != null ? l.getCategoryName() : "Sin categoría";
                Object[] acc = byItem.computeIfAbsent(key,
                        k -> new Object[] { l.getDescription(), 0, BigDecimal.ZERO, category });
                acc[1] = (Integer) acc[1] + l.getQuantity();
                acc[2] = ((BigDecimal) acc[2]).add(l.getLineTotal());
                tradeTotal = tradeTotal.add(l.getLineTotal());
            }
            boolean card = trade.getPaymentMethod() == PaymentMethod.CARD;
            if (card) {
                cardTotal = cardTotal.add(tradeTotal);
            } else {
                cashTotal = cashTotal.add(tradeTotal);
            }
            if (trade.isRefund()) { // resta importe y unidades, pero no es una venta
                refundCount++;
                refundTotal = refundTotal.subtract(tradeTotal);
            } else if (card) {
                cardCount++;
            } else {
                cashCount++;
            }
        }

        List<DailyReportDto.Row> products = new ArrayList<>();
        Map<String, List<DailyReportDto.Row>> byCategory = new java.util.TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        BigDecimal total = BigDecimal.ZERO;
        for (Object[] v : byItem.values()) {
            DailyReportDto.Row row = new DailyReportDto.Row((String) v[0], (Integer) v[1], (BigDecimal) v[2]);
            products.add(row);
            total = total.add(row.getTotal());
            byCategory.computeIfAbsent((String) v[3], k -> new ArrayList<>()).add(row);
        }
        products.sort((a, b) -> a.getName().compareToIgnoreCase(b.getName()));

        DailyReportDto report = new DailyReportDto();
        report.setDate(d);
        report.setTradeCount(cashCount + cardCount);
        report.setRefundCount(refundCount);
        report.setRefundTotal(refundTotal);
        report.setTotal(total);
        report.setCashTotal(cashTotal);
        report.setCardTotal(cardTotal);
        report.setCashCount(cashCount);
        report.setCardCount(cardCount);
        report.setProducts(products);
        for (Map.Entry<String, List<DailyReportDto.Row>> e : byCategory.entrySet()) {
            e.getValue().sort((a, b) -> a.getName().compareToIgnoreCase(b.getName()));
            report.getCategories().add(new DailyReportDto.CategoryBlock(e.getKey(), e.getValue()));
        }
        return report;
    }

    /**
     * Añade a cada venta el estado de envío a la AEAT y la URL del QR. Una sola consulta
     * para toda la lista. No hace nada si VERI*FACTU está desactivado.
     */
    private void enrich(Collection<TradeDto> dtos) {
        if (!verifactuProperties.isEnabled() || dtos.isEmpty()) {
            return;
        }
        List<Long> ids = new ArrayList<>();
        for (TradeDto d : dtos) {
            ids.add(d.getId());
        }
        Map<Long, BillingRecord> latest = new HashMap<>();
        Map<Long, BillingRecord> alta = new HashMap<>();
        for (BillingRecord r : billingRecordRepository.findByTradeIdIn(ids)) {
            latest.merge(r.getTradeId(), r, (a, b) -> a.getId() > b.getId() ? a : b);
            if (r.getType() == BillingRecordType.ALTA) {
                alta.put(r.getTradeId(), r);
            }
        }
        for (TradeDto d : dtos) {
            BillingRecord l = latest.get(d.getId());
            if (l != null) {
                d.setVerifactuStatus(l.getStatus().name());
            }
            BillingRecord a = alta.get(d.getId());
            if (a != null) {
                d.setVerifactuQrUrl(VerifactuQr.url(verifactuProperties.qrBaseUrl(), a.getNif(), a.getNumSerie(),
                        a.getFechaExpedicion(), a.getImporteTotal()));
            }
        }
    }

    private static BigDecimal currentPrice(Item item) {
        if (item.getPrice() == null || item.getPrice().signum() <= 0) {
            throw new IllegalArgumentException("El producto \"" + item.getName() + "\" no tiene precio de venta");
        }
        return item.getPrice().setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal igicRateOf(Category category) {
        if (category != null && category.getIgicRate() != null) {
            return category.getIgicRate();
        }
        return defaultIgicRate;

    }

}