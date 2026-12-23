package es.jonay.kb.shopsystem.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import es.jonay.kb.shopsystem.model.entities.CashMovement;

/** Datos de la caja para el panel. Importes con 2 decimales; los de dinero que sale, en positivo. */
public final class CashDtos {

    private CashDtos() {
    }

    /** Situación actual: caja abierta (o null) y fondo que se dejó en el último cierre. */
    public record Status(Session session, BigDecimal suggestedFloat) {
    }

    public record Movement(Long id, String type, BigDecimal amount, String reason, Instant createdAt, String createdBy) {
        public static Movement of(CashMovement m) {
            return new Movement(m.getId(), m.getType().name(), m.getAmount(), m.getReason(), m.getCreatedAt(),
                    m.getCreatedBy());
        }
    }

    /**
     * @param difference     contado - esperado en efectivo (negativo = falta dinero). Null si sigue abierta.
     * @param cardDifference lo mismo con el total del datáfono, si se indicó al cerrar.
     */
    public record Session(Long id, String status, Instant openedAt, String openedBy, BigDecimal openingFloat,
            Instant closedAt, String closedBy, int salesCount, BigDecimal cashSales, BigDecimal cardSales,
            BigDecimal cashRefunds, BigDecimal cardRefunds, BigDecimal cashCancelled, BigDecimal cardCancelled,
            BigDecimal movementsIn, BigDecimal movementsOut, BigDecimal expectedCash, BigDecimal countedCash,
            BigDecimal difference, BigDecimal expectedCard, BigDecimal countedCard, BigDecimal cardDifference,
            BigDecimal nextFloat, String note, List<Movement> movements) {
    }

    public record OpenRequest(BigDecimal openingFloat) {
    }

    /** type: IN (entra dinero) u OUT (sale). */
    public record MovementRequest(String type, BigDecimal amount, String reason) {
    }

    /**
     * @param countedCash efectivo contado en el cajón (con el fondo incluido)
     * @param countedCard total del datáfono (opcional)
     * @param nextFloat   lo que se deja en el cajón para la próxima apertura (opcional)
     */
    public record CloseRequest(BigDecimal countedCash, BigDecimal countedCard, BigDecimal nextFloat, String note,
            boolean print) {
    }
}
