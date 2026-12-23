package es.jonay.kb.shopsystem.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import es.jonay.kb.shopsystem.api.dto.CashDtos;
import es.jonay.kb.shopsystem.service.CashService;
import es.jonay.kb.shopsystem.service.TicketPrinterService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/cash")
@Tag(name = "CASH", description = "Apertura y cierre de caja")
public class CashController {

    private static final Logger logger = LoggerFactory.getLogger(CashController.class);

    private final CashService cash;
    private final TicketPrinterService printer;

    public CashController(CashService cash, TicketPrinterService printer) {
        this.cash = cash;
        this.printer = printer;
    }

    @GetMapping("/current")
    public CashDtos.Status current() {
        return cash.status();
    }

    @PostMapping("/open")
    public CashDtos.Session open(@RequestBody CashDtos.OpenRequest body) {
        return cash.open(body);
    }

    /** Entrada o retirada de efectivo. Abre el cajón para meter o sacar el dinero. */
    @PostMapping("/movements")
    public CashDtos.Session move(@RequestBody CashDtos.MovementRequest body, HttpServletRequest request) {
        CashDtos.Session session = cash.addMovement(body);
        try {
            printer.openCashDrawer(PrinterAddress.ip(request), PrinterAddress.PORT);
        } catch (Exception e) {
            logger.warn("No se pudo abrir el cajón (el movimiento se ha guardado igualmente): {}", e.getMessage());
        }
        return session;
    }

    @PostMapping("/close")
    public CashDtos.Session close(@RequestBody CashDtos.CloseRequest body, HttpServletRequest request) {
        CashDtos.Session session = cash.close(body);
        if (body.print()) {
            try {
                printer.printCashSession(session, PrinterAddress.ip(request), PrinterAddress.PORT);
            } catch (Exception e) {
                logger.warn("No se pudo imprimir el cierre (la caja se ha cerrado igualmente): {}", e.getMessage());
            }
        }
        return session;
    }

    /** Abre el cajón para contar el dinero. */
    @PostMapping("/open-drawer")
    public ResponseEntity<String> openDrawer(HttpServletRequest request) {
        return printing(() -> printer.openCashDrawer(PrinterAddress.ip(request), PrinterAddress.PORT),
                "No se pudo abrir el cajón");
    }

    @GetMapping("/sessions")
    public Page<CashDtos.Session> history(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return cash.history(page, size);
    }

    @GetMapping("/sessions/{id}")
    public CashDtos.Session byId(@PathVariable("id") Long id) {
        return cash.find(id);
    }

    @PostMapping("/sessions/{id}/print")
    public ResponseEntity<String> print(@PathVariable("id") Long id, HttpServletRequest request) {
        CashDtos.Session session = cash.find(id);
        return printing(() -> printer.printCashSession(session, PrinterAddress.ip(request), PrinterAddress.PORT),
                "No se pudo imprimir");
    }

    private interface PrinterJob {
        void run() throws Exception;
    }

    /** Aquí imprimir (o abrir) es el objetivo: si la impresora no responde, se avisa. */
    private static ResponseEntity<String> printing(PrinterJob job, String error) {
        try {
            job.run();
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            logger.warn("{}: {}", error, e.getMessage());
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(error + ": " + e.getMessage());
        }
    }
}
