package es.jonay.kb.shopsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.api.dto.TradeDto;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import es.jonay.kb.shopsystem.service.TicketPrinterService;
import es.jonay.kb.shopsystem.service.TradeService;

/** Ventas desde la caja: idempotencia, precios y descuentos, devoluciones, buscador y reimpresión. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@WithMockUser(username = "admin@test", roles = "ADMIN")
class SaleIntegrationTest {

    private static final String CTX = "/kiosco";
    private static final long AGUA = 8410000000001L;
    private static final long COPIA = 501L;
    private static final long IMAN = 502L;

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private TradeService trades;
    @MockBean
    private TicketPrinterService printer;

    private final ObjectMapper mapper = new ObjectMapper();
    private long bebidas;
    private long papeleria;

    private ResultActions send(MockHttpServletRequestBuilder b, String body) throws Exception {
        return mvc.perform(b.contextPath(CTX).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode ok(MockHttpServletRequestBuilder b, String body) throws Exception {
        return mapper.readTree(send(b, body).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    private JsonNode sale(String body) throws Exception {
        return ok(post(CTX + "/trade/sale"), body);
    }

    private ResultActions load(String path) throws Exception {
        return mvc.perform(get(CTX + path).contextPath(CTX));
    }

    private int stock(long id) {
        return jdbc.queryForObject("SELECT stock FROM items WHERE id = ?", Integer.class, id);
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }

    @BeforeEach
    void setUp() throws Exception {
        TestDatabase.cleanShop(jdbc);
        bebidas = ok(post(CTX + "/categories/"), "{\"name\":\"Bebidas\",\"igicRate\":7}").get("id").asLong();
        papeleria = ok(post(CTX + "/categories/"), "{\"name\":\"Papelería\",\"igicRate\":3}").get("id").asLong();
        item(AGUA, "Agua 50cl", "1.20", "0.50", bebidas, "[]");
        item(COPIA, "Fotocopia A4", "0.10", "0.01", papeleria,
                "[{\"minQuantity\":50,\"kind\":\"UNIT\",\"price\":0.05},{\"minQuantity\":10,\"kind\":\"UNIT\",\"price\":0.08}]");
        item(IMAN, "Imán volcán", "4.00", "1.00", papeleria, "[{\"minQuantity\":3,\"kind\":\"PACK\",\"price\":10}]");
    }

    private void item(long id, String name, String price, String net, long category, String tiers) throws Exception {
        ok(post(CTX + "/items/"), """
                {"id":%d,"name":"%s","price":%s,"net":%s,"categoryId":%d,"stock":100,"bareMinimun":0,"priceTiers":%s}
                """.formatted(id, name, price, net, category, tiers));
    }

    // ------------------------------------------------------------------ idempotencia

    @Test
    void repetirElCobroNoCreaOtraVentaNiAbreElCajonOtraVez() throws Exception {
        String body = """
                {"requestId":"cobro-0001","lines":[{"itemId":%d,"quantity":2}],"paymentMethod":"CASH","print":true}
                """.formatted(AGUA);
        JsonNode first = sale(body);
        JsonNode second = sale(body);

        assertThat(first.get("replayed").asBoolean()).isFalse();
        assertThat(second.get("replayed").asBoolean()).isTrue();
        assertThat(second.get("id")).isEqualTo(first.get("id"));
        assertThat(second.get("invoiceNumber").asText()).isEqualTo("T-000001");
        assertThat(count("trades")).isEqualTo(1);
        assertThat(stock(AGUA)).isEqualTo(98);
        verify(printer, times(1)).print(any(), anyString(), anyInt(), eq(true));

        // Otro cobro igual con otro identificador sí es otra venta.
        sale(body.replace("cobro-0001", "cobro-0002"));
        assertThat(count("trades")).isEqualTo(2);
        assertThat(stock(AGUA)).isEqualTo(96);
    }

    @Test
    void diezPeticionesIgualesALaVezGuardanUnaSolaVenta() throws Exception {
        SaleRequest request = new SaleRequest("cobro-simultaneo",
                List.of(new SaleRequest.Line(AGUA, 3, null, null, null, null)), "CASH", false, null, null);
        ExecutorService pool = Executors.newFixedThreadPool(10);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<TradeDto>> results = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            results.add(pool.submit(() -> {
                go.await();
                return trades.sell(request, PaymentMethod.CASH);
            }));
        }
        go.countDown();
        Set<Long> ids = new HashSet<>();
        int saved = 0;
        for (Future<TradeDto> f : results) {
            TradeDto t = f.get(30, TimeUnit.SECONDS);
            ids.add(t.getId());
            saved += t.isReplayed() ? 0 : 1;
        }
        pool.shutdown();

        assertThat(ids).hasSize(1);
        assertThat(saved).isEqualTo(1);
        assertThat(count("trades")).isEqualTo(1);
        assertThat(stock(AGUA)).isEqualTo(97);
    }

    @Test
    void mismoIdentificadorConOtraCestaAvisaYNoGuarda() throws Exception {
        sale("{\"requestId\":\"cobro-0001\",\"lines\":[{\"itemId\":%d,\"quantity\":2}]}".formatted(AGUA));

        send(post(CTX + "/trade/sale"),
                "{\"requestId\":\"cobro-0001\",\"lines\":[{\"itemId\":%d,\"quantity\":3}]}".formatted(AGUA))
                .andExpect(status().isConflict())
                .andExpect(content().string(Matchers.containsString("T-000001")))
                .andExpect(content().string(Matchers.containsString("2,40")));
        assertThat(count("trades")).isEqualTo(1);
        assertThat(stock(AGUA)).isEqualTo(98);
    }

    @Test
    void unaVentaQueFallaNoGastaElIdentificador() throws Exception {
        send(post(CTX + "/trade/sale"), "{\"requestId\":\"cobro-0001\",\"lines\":[{\"itemId\":999,\"quantity\":1}]}")
                .andExpect(status().isNotFound());
        JsonNode t = sale("{\"requestId\":\"cobro-0001\",\"lines\":[{\"itemId\":%d,\"quantity\":1}]}".formatted(AGUA));
        assertThat(t.get("invoiceNumber").asText()).isEqualTo("T-000001"); // y tampoco un número de ticket
    }

    @Test
    void siCambioUnPrecioNoSeCobraOtraCosa() throws Exception {
        send(post(CTX + "/trade/sale"),
                "{\"lines\":[{\"itemId\":%d,\"quantity\":2}],\"expectedTotal\":2.00}".formatted(AGUA))
                .andExpect(status().isPreconditionFailed())
                .andExpect(content().string(Matchers.containsString("2,40")));
        assertThat(count("trades")).isZero();
        sale("{\"lines\":[{\"itemId\":%d,\"quantity\":2}],\"expectedTotal\":2.4}".formatted(AGUA));
    }

    // ------------------------------------------------------------------ precio por cantidad, descuentos, importe libre

    @Test
    void precioPorCantidadYPack() throws Exception {
        JsonNode t = sale("""
                {"lines":[{"itemId":%d,"quantity":20},{"itemId":%d,"quantity":4}]}""".formatted(COPIA, IMAN));

        JsonNode copies = t.get("lines").get(0);
        assertThat(copies.get("listPrice").decimalValue()).isEqualByComparingTo("0.10");
        assertThat(copies.get("unitPrice").decimalValue()).isEqualByComparingTo("0.08");
        assertThat(copies.get("lineTotal").decimalValue()).isEqualByComparingTo("1.60");
        JsonNode magnets = t.get("lines").get(1);
        assertThat(magnets.get("unitPrice").decimalValue()).isEqualByComparingTo("4.00");
        assertThat(magnets.get("discount").decimalValue()).isEqualByComparingTo("2.00");
        assertThat(magnets.get("lineTotal").decimalValue()).isEqualByComparingTo("14.00");
        assertThat(t.get("total").decimalValue()).isEqualByComparingTo("15.60");
        assertAmounts();
    }

    @Test
    void descuentoDeLineaYDeTodaLaVentaConSuIgic() throws Exception {
        JsonNode t = sale("""
                {"lines":[{"itemId":%d,"quantity":5,"discount":{"type":"PERCENT","value":10}},{"itemId":%d,"quantity":1}],
                 "discount":{"type":"AMOUNT","value":1},"paymentMethod":"CARD"}""".formatted(AGUA, IMAN));

        // Agua 6,00 - 10 % = 5,40; imán 4,00. El euro se reparte 0,57 / 0,43.
        assertThat(t.get("lines").get(0).get("lineTotal").decimalValue()).isEqualByComparingTo("4.83");
        assertThat(t.get("lines").get(1).get("lineTotal").decimalValue()).isEqualByComparingTo("3.57");
        assertThat(t.get("total").decimalValue()).isEqualByComparingTo("8.40");
        assertThat(t.get("discountTotal").decimalValue()).isEqualByComparingTo("1.60");
        assertThat(t.get("lines").get(0).get("taxBase").decimalValue()).isEqualByComparingTo("4.51"); // 4,83 / 1,07
        assertThat(t.get("lines").get(1).get("taxBase").decimalValue()).isEqualByComparingTo("3.47"); // 3,57 / 1,03
        assertAmounts();

        send(post(CTX + "/trade/sale"), """
                {"lines":[{"itemId":%d,"quantity":1}],"discount":{"type":"AMOUNT","value":5}}""".formatted(AGUA))
                .andExpect(status().isBadRequest());
    }

    @Test
    void importeLibreSinProductoNiStock() throws Exception {
        JsonNode t = sale("""
                {"lines":[{"quantity":2,"description":" Encuadernación ","unitPrice":2.5,"categoryId":%d},
                          {"quantity":1,"unitPrice":0.35}]}""".formatted(papeleria));

        JsonNode binding = t.get("lines").get(0);
        assertThat(binding.get("itemId").isNull()).isTrue();
        assertThat(binding.get("description").asText()).isEqualTo("Encuadernación");
        assertThat(binding.get("lineTotal").decimalValue()).isEqualByComparingTo("5.00");
        assertThat(binding.get("taxRate").decimalValue()).isEqualByComparingTo("3");
        assertThat(binding.get("categoryName").asText()).isEqualTo("Papelería");
        assertThat(t.get("lines").get(1).get("description").asText()).isEqualTo("Varios");
        assertThat(t.get("lines").get(1).get("taxRate").decimalValue()).isEqualByComparingTo("7");
        assertThat(count("stock_movements WHERE type = 'SALE'")).isZero();
        assertAmounts();

        // Se puede anular, y entra en los informes por su nombre.
        load("/graphs/top-items").andExpect(jsonPath("$[0].name").value("Encuadernación"));
        send(post(CTX + "/trade/" + t.get("id").asLong() + "/cancel"), "").andExpect(status().isOk());

        for (String bad : new String[] { "{\"quantity\":1,\"unitPrice\":0}", "{\"quantity\":1,\"unitPrice\":-3}",
                "{\"quantity\":1,\"unitPrice\":3,\"categoryId\":99999}", "{\"quantity\":1}" }) {
            send(post(CTX + "/trade/sale"), "{\"lines\":[" + bad + "]}").andExpect(status().isBadRequest());
        }
    }

    @Test
    void elPrecioDeUnProductoLoPoneElServidor() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1,\"unitPrice\":0.01,\"description\":\"Gratis\"}]}"
                .formatted(AGUA));
        assertThat(t.get("total").decimalValue()).isEqualByComparingTo("1.20");
        assertThat(t.get("lines").get(0).get("description").asText()).isEqualTo("Agua 50cl");
    }

    @Test
    void tramosDeLaFicha() throws Exception {
        load("/items/" + COPIA).andExpect(jsonPath("$.priceTiers.length()").value(2))
                .andExpect(jsonPath("$.priceTiers[0].minQuantity").value(10)); // ordenados

        String base = "{\"id\":%d,\"name\":\"Fotocopia A4\",\"price\":0.10,\"net\":0.01,\"stock\":100,\"originalStock\":100"
                .formatted(COPIA);
        ok(post(CTX + "/items/"), base + "}"); // sin priceTiers: no se tocan
        load("/items/" + COPIA).andExpect(jsonPath("$.priceTiers.length()").value(2));
        ok(post(CTX + "/items/"), base + ",\"priceTiers\":[{\"minQuantity\":100,\"kind\":\"PACK\",\"price\":4}]}");
        load("/items/" + COPIA).andExpect(jsonPath("$.priceTiers.length()").value(1))
                .andExpect(jsonPath("$.priceTiers[0].kind").value("PACK"));
        for (String bad : new String[] { "{\"minQuantity\":1,\"kind\":\"UNIT\",\"price\":0.05}",
                "{\"minQuantity\":5,\"kind\":\"UNIT\",\"price\":0.10}", "{\"minQuantity\":5,\"kind\":\"PACK\",\"price\":0.50}",
                "{\"minQuantity\":5,\"price\":0.05}", "{\"minQuantity\":5,\"kind\":\"UNIT\",\"price\":0}",
                "{\"minQuantity\":5,\"kind\":\"UNIT\",\"price\":0.05},{\"minQuantity\":5,\"kind\":\"UNIT\",\"price\":0.04}" }) {
            send(post(CTX + "/items/"), base + ",\"priceTiers\":[" + bad + "]}").andExpect(status().isBadRequest());
        }
        ok(post(CTX + "/items/"), base + ",\"priceTiers\":[]}");
        load("/items/" + COPIA).andExpect(jsonPath("$.priceTiers.length()").value(0));

        // Un producto con tramos se puede borrar.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete(CTX + "/items/" + IMAN)
                .contextPath(CTX)).andExpect(status().isNoContent());
        assertThat(count("item_price_tiers")).isZero();
    }

    // ------------------------------------------------------------------ devoluciones

    @Test
    void devolverUnaParteRestaDinero_StockEInformes() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":5},{\"itemId\":%d,\"quantity\":1}],\"paymentMethod\":\"CASH\"}"
                .formatted(AGUA, IMAN));
        long id = t.get("id").asLong();
        long line = t.get("lines").get(0).get("id").asLong();

        JsonNode r = ok(post(CTX + "/trade/" + id + "/refund"), """
                {"requestId":"devol-0001","lines":[{"lineId":%d,"quantity":2}],"reason":"Caducada"}""".formatted(line));

        assertThat(r.get("invoiceNumber").asText()).isEqualTo("R-000001");
        assertThat(r.get("refundOfNumber").asText()).isEqualTo("T-000001");
        assertThat(r.get("total").decimalValue()).isEqualByComparingTo("-2.40");
        assertThat(r.get("lines").get(0).get("quantity").asInt()).isEqualTo(-2);
        assertThat(r.get("paymentMethod").asText()).isEqualTo("CASH");
        assertThat(stock(AGUA)).isEqualTo(97);
        verify(printer, times(2)).openCashDrawer(anyString(), anyInt()); // la venta y la devolución
        assertAmounts();

        load("/trade/" + id).andExpect(jsonPath("$.status").value("ISSUED"))
                .andExpect(jsonPath("$.total").value(10.00)).andExpect(jsonPath("$.refundedTotal").value(2.40))
                .andExpect(jsonPath("$.lines[0].refundedQuantity").value(2))
                .andExpect(jsonPath("$.lines[0].refundedTotal").value(2.40))
                .andExpect(jsonPath("$.lines[1].refundedQuantity").value(0));
        load("/graphs/summary").andExpect(jsonPath("$.current.revenue").value(7.60))
                .andExpect(jsonPath("$.current.trades").value(1)) // la devolución no es otra venta
                .andExpect(jsonPath("$.current.units").value(4))
                .andExpect(jsonPath("$.current.avgTicket").value(7.60));

        // Repetir la petición no devuelve dos veces; pedir más de lo que queda, tampoco.
        assertThat(ok(post(CTX + "/trade/" + id + "/refund"), """
                {"requestId":"devol-0001","lines":[{"lineId":%d,"quantity":2}],"reason":"Caducada"}""".formatted(line))
                .get("replayed").asBoolean()).isTrue();
        send(post(CTX + "/trade/" + id + "/refund"), "{\"lines\":[{\"lineId\":%d,\"quantity\":4}]}".formatted(line))
                .andExpect(status().isConflict()).andExpect(content().string(Matchers.containsString("solo quedan 3")));
        assertThat(stock(AGUA)).isEqualTo(97);

        // Con devoluciones no se puede anular entera; al anular la devolución, sí.
        send(post(CTX + "/trade/" + id + "/cancel"), "").andExpect(status().isConflict());
        send(post(CTX + "/trade/" + r.get("id").asLong() + "/cancel"), "").andExpect(status().isOk());
        assertThat(stock(AGUA)).isEqualTo(95);
        load("/trade/" + id).andExpect(jsonPath("$.refundedTotal").value(0.0));
        send(post(CTX + "/trade/" + id + "/cancel"), "").andExpect(status().isOk());
        assertThat(stock(AGUA)).isEqualTo(100);
        send(post(CTX + "/trade/" + id + "/refund"), "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}".formatted(line))
                .andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT SUM(quantity) FROM stock_movements WHERE item_id = " + AGUA, Integer.class))
                .isEqualTo(100);
    }

    @Test
    void devolverDeUnaEnUnaSumaExactamenteLoCobrado() throws Exception {
        // 3 imanes por 10,00 €: cada uno son 3,3333 €.
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":3}]}".formatted(IMAN));
        long line = t.get("lines").get(0).get("id").asLong();
        List<String> totals = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            totals.add(ok(post(CTX + "/trade/" + t.get("id").asLong() + "/refund"),
                    "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}".formatted(line)).get("total").decimalValue().toPlainString());
        }
        assertThat(totals.stream().map(BigDecimal::new).reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo("-10");
        assertThat(jdbc.queryForObject("SELECT SUM(total) FROM trades", BigDecimal.class)).isEqualByComparingTo("0");
        assertThat(jdbc.queryForObject("SELECT SUM(total_base) FROM trades", BigDecimal.class)).isEqualByComparingTo("0");
        assertThat(jdbc.queryForObject("SELECT SUM(total_tax) FROM trades", BigDecimal.class)).isEqualByComparingTo("0");
        assertAmounts();
    }

    @Test
    void devolverUnProductoRotoNoLoVuelveAPonerEnStock() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":2}],\"paymentMethod\":\"CARD\"}".formatted(AGUA));
        JsonNode r = ok(post(CTX + "/trade/" + t.get("id").asLong() + "/refund"), """
                {"lines":[{"lineId":%d,"quantity":1}],"restock":false}""".formatted(t.get("lines").get(0).get("id").asLong()));

        assertThat(r.get("paymentMethod").asText()).isEqualTo("CARD"); // igual que se pagó
        assertThat(stock(AGUA)).isEqualTo(98);
        assertThat(jdbc.queryForList("SELECT type FROM stock_movements WHERE trade_id = ? ORDER BY id", String.class,
                r.get("id").asLong())).containsExactly("SALE_RETURN", "LOSS");
        verify(printer, never()).openCashDrawer(anyString(), anyInt()); // con tarjeta el cajón no se abre
        send(post(CTX + "/trade/" + r.get("id").asLong() + "/cancel"), "").andExpect(status().isOk());
        assertThat(stock(AGUA)).isEqualTo(98);
    }

    @Test
    void dosDevolucionesALaVezNoDevuelvenDeMas() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":3}]}".formatted(AGUA));
        long id = t.get("id").asLong();
        String body = "{\"lines\":[{\"lineId\":%d,\"quantity\":2}]}".formatted(t.get("lines").get(0).get("id").asLong());
        ExecutorService pool = Executors.newFixedThreadPool(4);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            results.add(pool.submit(() -> {
                go.await();
                return mvc.perform(post(CTX + "/trade/" + id + "/refund").contextPath(CTX)
                        .with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors
                                .user("admin@test"))
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            }));
        }
        go.countDown();
        List<Integer> codes = new ArrayList<>();
        for (Future<Integer> f : results) {
            codes.add(f.get(30, TimeUnit.SECONDS));
        }
        pool.shutdown();
        assertThat(codes).containsOnlyOnce(200).containsOnly(200, 409);
        assertThat(stock(AGUA)).isEqualTo(99);
    }

    @Test
    void devolucionesNoValidas() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1}]}".formatted(AGUA));
        JsonNode other = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1}]}".formatted(AGUA));
        String url = CTX + "/trade/" + t.get("id").asLong() + "/refund";
        send(post(url), "{\"lines\":[]}").andExpect(status().isBadRequest());
        send(post(url), "{\"lines\":[{\"lineId\":1,\"quantity\":0}]}").andExpect(status().isBadRequest());
        send(post(url), "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}".formatted(other.get("lines").get(0).get("id").asLong()))
                .andExpect(status().isBadRequest());
        send(post(CTX + "/trade/999999/refund"), "{\"lines\":[{\"lineId\":1,\"quantity\":1}]}")
                .andExpect(status().isNotFound());
        JsonNode r = ok(post(url), "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}".formatted(t.get("lines").get(0).get("id").asLong()));
        send(post(CTX + "/trade/" + r.get("id").asLong() + "/refund"),
                "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}".formatted(r.get("lines").get(0).get("id").asLong()))
                .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ buscador y reimpresión

    @Test
    void buscarPorNumeroProductoCodigoYFecha() throws Exception {
        long water = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1}]}".formatted(AGUA)).get("id").asLong();
        JsonNode magnet = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1}]}".formatted(IMAN));
        jdbc.update("UPDATE trades SET date = '2026-01-10 12:00:00' WHERE id = ?", water);
        long refund = ok(post(CTX + "/trade/" + magnet.get("id").asLong() + "/refund"), "{\"lines\":[{\"lineId\":%d,\"quantity\":1}]}"
                .formatted(magnet.get("lines").get(0).get("id").asLong())).get("id").asLong();
        long magnetId = magnet.get("id").asLong();

        find("", refund, magnetId, water); // sin filtros: todas, la más reciente primero
        find("q=T-000001", water);
        find("q=t-2", magnetId);
        find("q=R-000001", refund);
        find("q=" + AGUA, water);
        find("q=AGUA", water); // sin distinguir mayúsculas
        find("q=iman", refund, magnetId); // ni acentos
        find("q=100%25"); // el % no es un comodín
        find("from=2026-01-10&to=2026-01-10", water);
        find("from=2026-01-11", refund, magnetId);
        find("from=2026-01-01&to=2026-01-31&q=iman");
        String today = LocalDate.now(ZoneId.of("Atlantic/Canary")).toString();
        find("from=" + today + "&to=" + today, refund, magnetId);
        load("/trade/search?from=2026-02-01&to=2026-01-01").andExpect(status().isBadRequest());
        load("/trade/search?q=2").andExpect(jsonPath("$.content[0].id").value(magnetId)); // solo el número
    }

    private void find(String query, long... ids) throws Exception {
        List<Integer> expected = new ArrayList<>();
        for (long id : ids) {
            expected.add((int) id);
        }
        load("/trade/search?" + query).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id").value(Matchers.equalTo(expected)));
    }

    @Test
    void reimprimirNoAbreElCajonYAvisaSiNoHayImpresora() throws Exception {
        long id = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":1}],\"paymentMethod\":\"CARD\"}".formatted(AGUA)).get("id").asLong();
        send(post(CTX + "/trade/" + id + "/print"), "").andExpect(status().isOk());
        verify(printer).printDuplicate(any(), anyString(), anyInt());
        verify(printer, never()).openCashDrawer(anyString(), anyInt());

        org.mockito.Mockito.doThrow(new java.io.IOException("sin papel")).when(printer).printDuplicate(any(), anyString(), anyInt());
        send(post(CTX + "/trade/" + id + "/print"), "").andExpect(status().isServiceUnavailable())
                .andExpect(content().string(Matchers.containsString("sin papel")));
        send(post(CTX + "/trade/999999/print"), "").andExpect(status().isNotFound());
    }

    @Test
    void resumenDelDiaConDevoluciones() throws Exception {
        JsonNode t = sale("{\"lines\":[{\"itemId\":%d,\"quantity\":5}],\"paymentMethod\":\"CASH\"}".formatted(AGUA));
        ok(post(CTX + "/trade/" + t.get("id").asLong() + "/refund"), "{\"lines\":[{\"lineId\":%d,\"quantity\":2}]}"
                .formatted(t.get("lines").get(0).get("id").asLong()));

        var report = trades.dailyReport(null);
        assertThat(report.getTradeCount()).isEqualTo(1);
        assertThat(report.getTotal()).isEqualByComparingTo("3.60");
        assertThat(report.getCashTotal()).isEqualByComparingTo("3.60");
        assertThat(report.getRefundCount()).isEqualTo(1);
        assertThat(report.getRefundTotal()).isEqualByComparingTo("2.40");
        assertThat(report.getProducts().get(0).getQuantity()).isEqualTo(3);
    }

    // ------------------------------------------------------------------ botones rápidos

    @Test
    void botonesRapidosEnElOrdenElegido() throws Exception {
        load("/items/quick").andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        ok(put(CTX + "/items/quick"), "[%d,%d]".formatted(IMAN, COPIA));
        load("/items/quick").andExpect(jsonPath("$[0].id").value(IMAN)).andExpect(jsonPath("$[1].id").value(COPIA))
                .andExpect(jsonPath("$[1].priceTiers.length()").value(2));
        ok(put(CTX + "/items/quick"), "[%d]".formatted(COPIA));
        load("/items/quick").andExpect(jsonPath("$.length()").value(1));
        // Editar la ficha no lo quita de los botones.
        ok(post(CTX + "/items/"), "{\"id\":%d,\"name\":\"Copia\",\"price\":0.10}".formatted(COPIA));
        load("/items/quick").andExpect(jsonPath("$[0].name").value("Copia"));
        send(put(CTX + "/items/quick"), "[424242]").andExpect(status().isNotFound());
        send(put(CTX + "/items/quick"), "[%d,%d]".formatted(COPIA, COPIA)).andExpect(status().isBadRequest());
        load("/items/quick").andExpect(jsonPath("$.length()").value(1));
    }

    /** En toda línea: importe = precio x cantidad - descuento, y base + cuota = importe. Y la venta suma sus líneas. */
    private void assertAmounts() {
        assertThat(count("trade_lines WHERE line_total <> unit_price * quantity - discount")).isZero();
        assertThat(count("trade_lines WHERE tax_base + tax_amount <> line_total")).isZero();
        assertThat(count("""
                trades t WHERE (t.total, t.total_base, t.total_tax, t.discount_total) <>
                (SELECT SUM(line_total), SUM(tax_base), SUM(tax_amount), SUM(discount) FROM trade_lines l WHERE l.trade_id = t.id)
                """)).isZero();
    }
}
