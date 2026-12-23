package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.regex.Pattern;

import es.jonay.kb.shopsystem.api.dto.RefundRequest;
import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;

/** Identificador de un cobro y huella de su contenido (para no guardar dos veces la misma venta). */
record ClientRequest(String id, String hash) {

    private static final Pattern VALID = Pattern.compile("[A-Za-z0-9_-]{8,64}");

    static ClientRequest none() {
        return new ClientRequest(null, null);
    }

    boolean present() {
        return id != null;
    }

    static ClientRequest of(SaleRequest r, PaymentMethod method) {
        if (r.requestId() == null) {
            return none();
        }
        StringBuilder s = new StringBuilder("sale|").append(method);
        discount(s, r.discount());
        if (r.lines() != null) {
            for (SaleRequest.Line l : r.lines()) {
                if (l == null) {
                    continue;
                }
                s.append("\nL|").append(l.itemId()).append('|').append(l.quantity());
                if (l.itemId() == null) {
                    s.append('|').append(l.description()).append('|').append(number(l.unitPrice())).append('|')
                            .append(l.categoryId());
                }
                discount(s, l.discount());
            }
        }
        return create(r.requestId(), s.toString());
    }

    static ClientRequest of(RefundRequest r, Long tradeId) {
        if (r.requestId() == null) {
            return none();
        }
        StringBuilder s = new StringBuilder("refund|").append(tradeId).append('|').append(r.paymentMethod()).append('|')
                .append(r.restock());
        if (r.lines() != null) {
            for (RefundRequest.Line l : r.lines()) {
                if (l != null) {
                    s.append("\nL|").append(l.lineId()).append('|').append(l.quantity());
                }
            }
        }
        return create(r.requestId(), s.toString());
    }

    private static ClientRequest create(String id, String content) {
        if (!VALID.matcher(id).matches()) {
            throw new IllegalArgumentException("Identificador de la petición no válido");
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
            return new ClientRequest(id, HexFormat.of().formatHex(digest));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void discount(StringBuilder s, SaleRequest.Discount d) {
        if (d != null && d.value() != null && d.value().signum() != 0) {
            s.append("|D").append(d.type()).append(number(d.value()));
        }
    }

    private static String number(BigDecimal v) {
        return v == null ? "" : v.stripTrailingZeros().toPlainString();
    }
}
