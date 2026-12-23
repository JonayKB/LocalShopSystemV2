package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.model.entities.PriceTier;

/**
 * Cálculo de importes de una venta: precio por cantidad y descuentos. Sin estado ni base de datos.
 * El panel repite estas mismas cuentas en {@code utils/pricing.ts} para enseñar el total antes de
 * cobrar: si se cambia una regla aquí, hay que cambiarla también allí.
 */
public final class SalePricing {

    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2);

    private SalePricing() {
    }

    /** Precio aplicado a una línea. Importe = unitPrice * cantidad - discount. */
    public record Priced(BigDecimal unitPrice, BigDecimal discount) {
    }

    /**
     * La opción más barata entre el precio normal, el mejor precio por unidad que alcance la
     * cantidad y los packs (los que quepan, y el resto al precio normal).
     */
    public static Priced price(BigDecimal listPrice, List<PriceTier> tiers, int quantity) {
        BigDecimal normal = listPrice.multiply(BigDecimal.valueOf(quantity));
        Priced best = new Priced(listPrice, ZERO);
        BigDecimal bestTotal = normal;
        if (tiers == null || tiers.isEmpty()) {
            return best;
        }
        for (PriceTier t : tiers) {
            if (t.kind() == PriceTier.Kind.UNIT && quantity >= t.minQuantity()) {
                BigDecimal total = t.price().multiply(BigDecimal.valueOf(quantity));
                if (total.compareTo(bestTotal) < 0) {
                    bestTotal = total;
                    best = new Priced(money(t.price()), ZERO);
                }
            }
        }
        BigDecimal packs = packTotal(listPrice, tiers, quantity);
        if (packs.compareTo(bestTotal) < 0) {
            best = new Priced(listPrice, money(normal.subtract(packs)));
        }
        return best;
    }

    private static BigDecimal packTotal(BigDecimal listPrice, List<PriceTier> tiers, int quantity) {
        List<PriceTier> packs = new ArrayList<>(tiers.stream().filter(t -> t.kind() == PriceTier.Kind.PACK).toList());
        packs.sort(Comparator.comparing(PriceTier::minQuantity).reversed());
        BigDecimal total = BigDecimal.ZERO;
        int left = quantity;
        for (PriceTier p : packs) {
            int times = left / p.minQuantity();
            total = total.add(p.price().multiply(BigDecimal.valueOf(times)));
            left -= times * p.minQuantity();
        }
        return total.add(listPrice.multiply(BigDecimal.valueOf(left)));
    }

    /** Importe de un descuento sobre {@code amount}. null = sin descuento. */
    public static BigDecimal discount(SaleRequest.Discount d, BigDecimal amount, String what) {
        if (d == null || d.value() == null || d.value().signum() == 0) {
            return ZERO;
        }
        if (d.value().signum() < 0) {
            throw new IllegalArgumentException("El descuento de " + what + " no puede ser negativo");
        }
        String type = d.type() == null ? "" : d.type().trim().toUpperCase();
        BigDecimal result = switch (type) {
            case "PERCENT" -> {
                if (d.value().compareTo(HUNDRED) > 0) {
                    throw new IllegalArgumentException("El descuento de " + what + " no puede superar el 100 %");
                }
                yield amount.multiply(d.value()).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            }
            case "AMOUNT" -> money(d.value());
            default -> throw new IllegalArgumentException("Tipo de descuento no válido: " + d.type());
        };
        if (result.compareTo(amount) > 0) {
            throw new IllegalArgumentException("El descuento de " + what + " es mayor que su importe");
        }
        return result;
    }

    /**
     * Reparte un descuento de toda la venta entre sus líneas en proporción a su importe, para que
     * cada una lleve su IGIC correcto. La suma de las partes es exactamente {@code discount}: los
     * céntimos sueltos van a las líneas con mayor resto.
     */
    public static List<BigDecimal> prorate(BigDecimal discount, List<BigDecimal> amounts) {
        BigDecimal total = amounts.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        long cents = discount.movePointRight(2).longValueExact();
        long[] share = new long[amounts.size()];
        if (cents > 0 && total.signum() > 0) {
            BigDecimal[] rest = new BigDecimal[amounts.size()];
            long given = 0;
            for (int i = 0; i < share.length; i++) {
                BigDecimal exact = amounts.get(i).multiply(BigDecimal.valueOf(cents)).divide(total, 12, RoundingMode.DOWN);
                share[i] = exact.setScale(0, RoundingMode.DOWN).longValueExact();
                rest[i] = exact.subtract(BigDecimal.valueOf(share[i]));
                given += share[i];
            }
            List<Integer> order = new ArrayList<>();
            for (int i = 0; i < share.length; i++) {
                order.add(i);
            }
            order.sort(Comparator.comparing((Integer i) -> rest[i]).reversed());
            for (int k = 0; given < cents; k = (k + 1) % share.length) {
                int i = order.get(k);
                if (share[i] < amounts.get(i).movePointRight(2).longValueExact()) { // nunca una línea en negativo
                    share[i]++;
                    given++;
                }
            }
        }
        List<BigDecimal> out = new ArrayList<>();
        for (long s : share) {
            out.add(BigDecimal.valueOf(s, 2));
        }
        return out;
    }

    /** Base imponible de un importe con el IGIC incluido. La cuota es el importe menos la base. */
    public static BigDecimal taxBase(BigDecimal totalWithTax, BigDecimal ratePct) {
        BigDecimal divisor = BigDecimal.ONE.add(ratePct.divide(HUNDRED, 6, RoundingMode.HALF_UP));
        return totalWithTax.divide(divisor, 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal money(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }
}
