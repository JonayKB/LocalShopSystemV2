package es.jonay.kb.shopsystem.api.dto;

import java.util.List;

/**
 * Devolución de parte (o todo) de una venta.
 *
 * @param requestId     como en {@link SaleRequest}: repetirlo no devuelve dos veces
 * @param paymentMethod cómo se devuelve el dinero; null = igual que se pagó
 * @param restock       false = el producto no vuelve a la venta (roto, abierto...): queda como merma
 */
public record RefundRequest(String requestId, List<Line> lines, String reason, String paymentMethod, Boolean restock,
        boolean print) {
    public record Line(Long lineId, Integer quantity) {
    }
}
