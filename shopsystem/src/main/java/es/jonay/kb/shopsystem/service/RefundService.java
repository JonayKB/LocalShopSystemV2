package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.TreeMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.RefundRequest;
import es.jonay.kb.shopsystem.api.dto.TradeDto;
import es.jonay.kb.shopsystem.api.exceptions.ConflictException;
import es.jonay.kb.shopsystem.api.mappers.TradeMapper;
import es.jonay.kb.shopsystem.model.entities.InvoiceCounter;
import es.jonay.kb.shopsystem.model.entities.Item;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import es.jonay.kb.shopsystem.model.entities.StockMovementType;
import es.jonay.kb.shopsystem.model.entities.Trade;
import es.jonay.kb.shopsystem.model.entities.TradeLine;
import es.jonay.kb.shopsystem.model.entities.TradeStatus;
import es.jonay.kb.shopsystem.model.repository.IItemRepository;
import es.jonay.kb.shopsystem.model.repository.ITradeRepository;

/**
 * Devoluciones parciales. Una devolución es un documento nuevo, con su propia serie, enlazado a la
 * venta original y con cantidades e importes negativos: la venta no se toca, y caja e informes
 * restan solos.
 */
@Service
public class RefundService {

    private final TradeService trades;
    private final ITradeRepository tradeRepository;
    private final IItemRepository items;
    private final InventoryService inventory;
    private final CashService cash;
    private final String series;

    public RefundService(TradeService trades, ITradeRepository tradeRepository, IItemRepository items,
            InventoryService inventory, CashService cash,
            @Value("${shop.invoice.refund-series:R}") String series,
            @Value("${shop.invoice.series:T}") String saleSeries) {
        if (series.equalsIgnoreCase(saleSeries)) {
            throw new IllegalStateException("La serie de devoluciones debe ser distinta de la de ventas (" + saleSeries + ")");
        }
        this.trades = trades;
        this.tradeRepository = tradeRepository;
        this.items = items;
        this.inventory = inventory;
        this.cash = cash;
        this.series = series;
    }

    @Transactional
    public TradeDto refund(Long tradeId, RefundRequest request) {
        Map<Long, Integer> wanted = wanted(request);
        ClientRequest client = ClientRequest.of(request, tradeId);

        InvoiceCounter counter = trades.lockCounter(series);
        Optional<TradeDto> already = trades.findReplayed(client);
        if (already.isPresent()) {
            return already.get();
        }
        Trade sale = tradeRepository.findByIdForUpdate(tradeId)
                .orElseThrow(() -> new NoSuchElementException("Venta no encontrada: " + tradeId));
        if (sale.isRefund()) {
            throw new IllegalArgumentException("Esto ya es una devolución. Si fue un error, anúlala.");
        }
        if (sale.getStatus() == TradeStatus.CANCELLED) {
            throw new ConflictException("La venta está anulada: ya se devolvió entera");
        }

        Map<Long, TradeLine> lines = new HashMap<>();
        sale.getLines().forEach(l -> lines.put(l.getId(), l));
        Map<Long, Object[]> refunded = new HashMap<>();
        tradeRepository.refundedByLine(List.of(tradeId)).forEach(r -> refunded.put((Long) r[0], r));

        Trade refund = new Trade();
        refund.setRefundOf(sale);
        refund.setRefundReason(CashService.text(request.reason(), 255));
        refund.setPaymentMethod(request.paymentMethod() == null || request.paymentMethod().isBlank()
                ? sale.getPaymentMethod()
                : PaymentMethod.parse(request.paymentMethod()));
        for (Map.Entry<Long, Integer> w : wanted.entrySet()) {
            TradeLine original = lines.get(w.getKey());
            if (original == null) {
                throw new IllegalArgumentException("La línea " + w.getKey() + " no es de esta venta");
            }
            refund.addLine(refundLine(original, w.getValue(), refunded.get(original.getId())));
        }
        TradeService.sumTotals(refund);
        refund.setCashSessionId(cash.currentSessionId());
        refund.setClientRequest(client.id(), client.hash());

        Trade saved = trades.issue(refund, counter);
        returnStock(saved, sale, !Boolean.FALSE.equals(request.restock()));
        return trades.toEnrichedDto(saved);
    }

    private static Map<Long, Integer> wanted(RefundRequest request) {
        if (request.lines() == null || request.lines().isEmpty()) {
            throw new IllegalArgumentException("Elige qué productos se devuelven");
        }
        Map<Long, Integer> wanted = new LinkedHashMap<>();
        for (RefundRequest.Line l : request.lines()) {
            if (l == null || l.lineId() == null || l.quantity() == null || l.quantity() <= 0) {
                throw new IllegalArgumentException("La cantidad a devolver debe ser mayor que 0");
            }
            wanted.merge(l.lineId(), l.quantity(), Integer::sum);
        }
        return wanted;
    }

    /**
     * Línea de devolución de {@code quantity} unidades. Se calcula por acumulado (lo que tocaría
     * tener devuelto menos lo ya devuelto): al devolverlo todo, aunque sea en varias veces, suma
     * exactamente lo que se cobró, también con descuentos que no dividen en céntimos justos.
     */
    private static TradeLine refundLine(TradeLine o, int quantity, Object[] already) {
        int before = already == null ? 0 : -((Number) already[1]).intValue();
        BigDecimal totalBefore = already == null ? BigDecimal.ZERO : ((BigDecimal) already[2]).negate();
        BigDecimal baseBefore = already == null ? BigDecimal.ZERO : ((BigDecimal) already[3]).negate();
        int left = o.getQuantity() - before;
        if (quantity > left) {
            throw new ConflictException(left == 0 ? "\"" + o.getDescription() + "\" ya se devolvió"
                    : "De \"" + o.getDescription() + "\" solo quedan " + left + " por devolver");
        }
        BigDecimal total = share(o.getLineTotal(), before + quantity, o.getQuantity()).subtract(totalBefore);
        BigDecimal base = share(o.getTaxBase(), before + quantity, o.getQuantity()).subtract(baseBefore);

        TradeLine line = new TradeLine();
        line.setRefundOfLineId(o.getId());
        line.setItemId(o.getItemId());
        line.setDescription(o.getDescription());
        line.setQuantity(-quantity);
        line.setListPrice(o.getListPrice());
        line.setUnitPrice(o.getUnitPrice());
        line.setTaxRate(o.getTaxRate());
        line.setLineTotal(total.negate());
        line.setTaxBase(base.negate());
        line.setTaxAmount(line.getLineTotal().subtract(line.getTaxBase()));
        line.setDiscount(o.getUnitPrice().multiply(BigDecimal.valueOf(-quantity)).subtract(line.getLineTotal()));
        line.setUnitCost(o.getUnitCost());
        line.setCategoryId(o.getCategoryId());
        line.setCategoryName(o.getCategoryName());
        return line;
    }

    private static BigDecimal share(BigDecimal amount, int part, int whole) {
        return amount.multiply(BigDecimal.valueOf(part)).divide(BigDecimal.valueOf(whole), 2, RoundingMode.HALF_UP);
    }

    private void returnStock(Trade refund, Trade sale, boolean restock) {
        Map<Long, Integer> units = new TreeMap<>(); // ordenado por id: evita bloqueos cruzados
        for (TradeLine l : refund.getLines()) {
            if (l.getItemId() != null) {
                units.merge(l.getItemId(), -l.getQuantity(), Integer::sum);
            }
        }
        String ref = "Devolución " + TradeMapper.invoiceNumber(refund) + " de la venta "
                + Optional.ofNullable(TradeMapper.invoiceNumber(sale)).orElse(String.valueOf(sale.getId()));
        units.forEach((itemId, quantity) -> {
            if (!items.existsById(itemId)) {
                return; // producto borrado después de la venta: no hay stock que devolver
            }
            Item item = inventory.lock(itemId);
            inventory.apply(item, StockMovementType.SALE_RETURN, quantity, null, refund.getId(), ref);
            if (!restock) {
                inventory.apply(item, StockMovementType.LOSS, -quantity, null, refund.getId(),
                        "No vuelve a la venta. " + ref);
            }
        });
    }
}
