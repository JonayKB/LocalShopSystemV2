package es.jonay.kb.shopsystem.model.entities;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * Precio por cantidad de un producto.
 * <ul>
 * <li>UNIT: desde {@code minQuantity} unidades, todas salen a {@code price} cada una.</li>
 * <li>PACK: cada {@code minQuantity} unidades cuestan {@code price} en total ("3 por 10 €").</li>
 * </ul>
 */
@Embeddable
public record PriceTier(
        @Column(name = "min_quantity", nullable = false) Integer minQuantity,
        @Enumerated(EnumType.STRING) @Column(name = "kind", nullable = false, length = 10) Kind kind,
        @Column(name = "price", nullable = false, precision = 10, scale = 2) BigDecimal price) {

    public enum Kind {
        UNIT, PACK
    }
}
