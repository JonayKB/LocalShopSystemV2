package es.jonay.kb.shopsystem.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.model.entities.PriceTier;

/** Los mismos casos que utils/pricing.test.ts del panel: las dos cuentas tienen que coincidir. */
class SalePricingTest {

    private static final List<PriceTier> COPIES = List.of(unit(10, "0.08"), unit(50, "0.05"));
    private static final List<PriceTier> MAGNETS = List.of(pack(3, "10.00"), pack(6, "18.00"));

    private static PriceTier unit(int n, String price) {
        return new PriceTier(n, PriceTier.Kind.UNIT, new BigDecimal(price));
    }

    private static PriceTier pack(int n, String price) {
        return new PriceTier(n, PriceTier.Kind.PACK, new BigDecimal(price));
    }

    private static String total(String price, List<PriceTier> tiers, int quantity) {
        SalePricing.Priced p = SalePricing.price(new BigDecimal(price), tiers, quantity);
        return p.unitPrice().multiply(BigDecimal.valueOf(quantity)).subtract(p.discount()).toPlainString();
    }

    @ParameterizedTest
    @CsvSource({ "1,0.10", "9,0.90", "10,0.80", "49,3.92", "50,2.50", "100,5.00" })
    void precioPorUnidadDesdeCiertaCantidad(int quantity, String expected) {
        assertThat(total("0.10", COPIES, quantity)).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({ "1,4.00", "2,8.00", "3,10.00", "4,14.00", "5,18.00", "6,18.00", "7,22.00", "9,28.00", "12,36.00" })
    void packsYElRestoAlPrecioNormal(int quantity, String expected) {
        assertThat(total("4.00", MAGNETS, quantity)).isEqualTo(expected);
    }

    @Test
    void siHayPackYUnidadGanaElMasBarato() {
        List<PriceTier> both = List.of(pack(3, "10.00"), unit(5, "3.00"));
        assertThat(total("4.00", both, 3)).isEqualTo("10.00");
        assertThat(total("4.00", both, 6)).isEqualTo("18.00"); // 6 x 3,00 y no 2 packs (20,00)
    }

    @Test
    void siElPrecioNormalBajaDelTramoNuncaSeCobraMas() {
        assertThat(total("0.05", COPIES, 20)).isEqualTo("1.00");
        assertThat(total("3.00", MAGNETS, 3)).isEqualTo("9.00");
    }

    @Test
    void descuentosEnPorcentajeYEnEuros() {
        assertThat(discount("PERCENT", "10", "3.45")).isEqualByComparingTo("0.35"); // 0,345 redondea hacia arriba
        assertThat(discount("PERCENT", "100", "3.45")).isEqualByComparingTo("3.45");
        assertThat(discount("AMOUNT", "1.50", "3.45")).isEqualByComparingTo("1.50");
        assertThat(discount("AMOUNT", "0", "3.45")).isEqualByComparingTo("0");
        assertThat(SalePricing.discount(null, new BigDecimal("3.45"), "x")).isEqualByComparingTo("0");
    }

    @Test
    void descuentosNoValidos() {
        assertThatThrownBy(() -> discount("PERCENT", "101", "3.45")).hasMessageContaining("100 %");
        assertThatThrownBy(() -> discount("AMOUNT", "3.46", "3.45")).hasMessageContaining("mayor que su importe");
        assertThatThrownBy(() -> discount("AMOUNT", "-1", "3.45")).hasMessageContaining("negativo");
        assertThatThrownBy(() -> discount("REGALO", "1", "3.45")).hasMessageContaining("no válido");
    }

    private static BigDecimal discount(String type, String value, String amount) {
        return SalePricing.discount(new SaleRequest.Discount(type, new BigDecimal(value)), new BigDecimal(amount), "x");
    }

    @Test
    void elRepartoSumaExactamenteElDescuento() {
        assertThat(prorate("1.00", "1.00", "1.00", "1.00")).containsExactly("0.34", "0.33", "0.33");
        assertThat(prorate("0.01", "5.00", "5.00")).containsExactly("0.01", "0.00");
        assertThat(prorate("0.00", "5.00", "5.00")).containsExactly("0.00", "0.00");
        assertThat(prorate("3.00", "1.00", "2.00")).containsExactly("1.00", "2.00"); // 100 %: nada en negativo
        assertThat(prorate("0.02", "0.00", "0.01", "0.01")).containsExactly("0.00", "0.01", "0.01");
    }

    private static List<String> prorate(String discount, String... amounts) {
        return SalePricing.prorate(new BigDecimal(discount), java.util.Arrays.stream(amounts).map(BigDecimal::new).toList())
                .stream().map(BigDecimal::toPlainString).toList();
    }
}
