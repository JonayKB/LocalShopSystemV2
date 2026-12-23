package es.jonay.kb.shopsystem.web;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import es.jonay.kb.shopsystem.api.dto.DailyReportDto;
import es.jonay.kb.shopsystem.api.dto.ItemDto;
import es.jonay.kb.shopsystem.api.dto.RefundRequest;
import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.api.dto.TradeDto;
import es.jonay.kb.shopsystem.service.RefundService;
import es.jonay.kb.shopsystem.service.TicketPrinterService;
import es.jonay.kb.shopsystem.service.TradeService;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("trade")
public class TradeController {
    private static final int PORT = PrinterAddress.PORT;
    private final TradeService tradeService;
    private final RefundService refundService;
    private final TicketPrinterService ticketPrinterService;
    private static final Logger logger = LoggerFactory.getLogger(TradeController.class);

    public TradeController(TradeService tradeService, RefundService refundService,
            TicketPrinterService ticketPrinterService) {
        this.tradeService = tradeService;
        this.refundService = refundService;
        this.ticketPrinterService = ticketPrinterService;
    }

    @GetMapping("/")
    public List<TradeDto> getAll() {
        return tradeService.findAll();
    }

    @GetMapping("/{id}")
    public Optional<TradeDto> getById(@PathVariable(name = "id") final Long id) {
        return tradeService.findById(id);
    }

    @PostMapping("/")
    public TradeDto save(@RequestBody TradeDto entity) {
        return tradeService.save(entity);
    }

    /**
     * Venta desde la caja. Imprime y abre el cajón si toca. Repetir la petición con el mismo
     * requestId (se cortó la conexión) no crea otra venta.
     */
    @PostMapping("/sale")
    public TradeDto sale(@RequestBody SaleRequest sale, HttpServletRequest request) {
        PaymentMethod method = PaymentMethod.parse(sale.paymentMethod());
        TradeDto trade = tradeService.sell(sale, method);
        if (!trade.isReplayed()) { // cobro repetido: el cajón ya se abrió y el ticket ya se imprimió
            afterSale(trade, method, sale.print(), request);
        }
        return trade;
    }

    /** Devuelve parte de una venta. Crea un documento nuevo con importes negativos. */
    @PostMapping("/{id}/refund")
    public TradeDto refund(@PathVariable(name = "id") final Long id, @RequestBody RefundRequest refund,
            HttpServletRequest request) {
        TradeDto trade = refundService.refund(id, refund);
        if (!trade.isReplayed()) {
            afterSale(trade, PaymentMethod.parse(trade.getPaymentMethod()), refund.print(), request);
        }
        return trade;
    }

    /** Vuelve a imprimir el ticket, marcado como duplicado. No abre el cajón. */
    @PostMapping("/{id}/print")
    public ResponseEntity<String> reprint(@PathVariable(name = "id") final Long id, HttpServletRequest request) {
        TradeDto trade = tradeService.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Venta no encontrada: " + id));
        try {
            ticketPrinterService.printDuplicate(trade, PrinterAddress.ip(request), PrinterAddress.PORT);
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            logger.warn("No se pudo reimprimir el ticket: {}", e.getMessage());
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body("No se pudo imprimir: " + e.getMessage());
        }
    }

    /** Buscador: fechas (incluidas), número de ticket, código de barras o nombre de producto. */
    @GetMapping("/search")
    public Page<TradeDto> search(
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "12") int size) {
        return tradeService.search(from, to, q, page, size);
    }

    /** Formato antiguo: un elemento por unidad vendida. Se mantiene por compatibilidad. */
    @Deprecated
    @PostMapping("/newTrade")
    public TradeDto saveList(@RequestBody List<ItemDto> items,
            @RequestParam(name = "print", defaultValue = "false") boolean print,
            @RequestParam(name = "paymentMethod", defaultValue = "CASH") String paymentMethod,
            HttpServletRequest request) {
        PaymentMethod method = PaymentMethod.parse(paymentMethod);
        TradeDto trade = tradeService.saveList(items, method);
        afterSale(trade, method, print, request);
        return trade;
    }

    /** Ticket y cajón (impresora del cliente). Un fallo aquí nunca afecta a la venta ya guardada. */
    private void afterSale(TradeDto trade, PaymentMethod method, boolean print, HttpServletRequest request) {
        String clientIp = PrinterAddress.ip(request);
        try {
            // Con tarjeta no entra dinero en el cajón: no se abre.
            boolean openDrawer = method == PaymentMethod.CASH;
            if (print) {
                ticketPrinterService.print(trade, clientIp, PORT, openDrawer);
            } else if (openDrawer) {
                ticketPrinterService.openCashDrawer(clientIp, PORT);
            }
        } catch (Exception e) {
            logger.warn("Impresora no disponible (la venta se ha guardado igualmente): {}", e.getMessage());
        }
    }

    /**
     * Imprime en la impresora de tickets el resumen del día (hoy si no se indica fecha).
     * mode=products: todos los productos vendidos; mode=categories: agrupados por categoría.
     * A diferencia del ticket de venta, aquí imprimir es el objetivo: si no hay impresora se avisa.
     */
    @PostMapping("/print-daily")
    public ResponseEntity<?> printDaily(
            @RequestParam(name = "mode", defaultValue = "products") String mode,
            @RequestParam(name = "date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            HttpServletRequest request) {
        if (!"products".equals(mode) && !"categories".equals(mode)) {
            return ResponseEntity.badRequest().body("mode debe ser 'products' o 'categories'");
        }
        DailyReportDto report = tradeService.dailyReport(date);
        String clientIp = request.getHeader("X-Forwarded-For");
        if (clientIp == null || clientIp.isEmpty()) {
            clientIp = request.getRemoteAddr();

        }
        try {
            ticketPrinterService.printDailyReport(report, "categories".equals(mode), clientIp, PORT);
        } catch (Exception e) {
            logger.warn("No se pudo imprimir el resumen del día: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body("No se pudo imprimir: " + e.getMessage());
        }
        return ResponseEntity.ok().build();
    }

    @GetMapping("/range")
    public List<TradeDto> getTradesInRange(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate) {
        return tradeService.findTradesInRange(startDate, endDate);
    }

    /** Anula la venta (no la borra). Devuelve la venta con estado CANCELLED. */
    @PostMapping("/{id}/cancel")
    public ResponseEntity<TradeDto> cancel(@PathVariable(name = "id") final Long id,
            @RequestParam(name = "reason", required = false) String reason) {
        try {
            return ResponseEntity.ok(tradeService.cancel(id, reason));
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * Compatibilidad con el panel actual: DELETE ya no borra, anula.
     * Cuando el frontend use POST /{id}/cancel se puede retirar.
     */
    @Deprecated
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteById(@PathVariable(name = "id") final Long id) {
        try {
            tradeService.cancel(id, null);
            return ResponseEntity.noContent().build();
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/{page}/{size}")
    public Page<TradeDto> getPage(@PathVariable("page") int page, @PathVariable("size") int size) {
        return tradeService.getPage(page, size);
    }
}