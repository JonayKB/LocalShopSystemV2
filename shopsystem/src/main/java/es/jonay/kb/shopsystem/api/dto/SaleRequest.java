package es.jonay.kb.shopsystem.api.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Venta desde la caja: una línea por producto con su cantidad (no un elemento por unidad).
 *
 * @param requestId     identificador del cobro que genera la caja. Si se repite, no se crea otra
 *                      venta: se devuelve la que ya se guardó. Opcional por compatibilidad.
 * @param paymentMethod CASH o CARD
 * @param print         imprimir el ticket
 * @param discount      descuento sobre toda la venta (además de los de cada línea)
 * @param expectedTotal total que ve quien cobra. Si no coincide con el del servidor (cambió un
 *                      precio), la venta no se guarda. Opcional.
 */
public record SaleRequest(String requestId, List<Line> lines, String paymentMethod, boolean print, Discount discount,
        BigDecimal expectedTotal) {

    /**
     * Producto ({@code itemId}) o importe libre (sin itemId: {@code description}, {@code unitPrice}
     * con IGIC incluido y, si se quiere, {@code categoryId}, que decide el tipo de IGIC).
     * El precio de un producto lo pone siempre el servidor.
     */
    public record Line(Long itemId, Integer quantity, String description, BigDecimal unitPrice, Long categoryId,
            Discount discount) {
    }

    /** type: PERCENT (value en %) o AMOUNT (value en euros). */
    public record Discount(String type, BigDecimal value) {
    }
}
