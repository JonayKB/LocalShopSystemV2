package es.jonay.kb.shopsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import es.jonay.kb.shopsystem.api.dto.CashDtos;
import es.jonay.kb.shopsystem.api.dto.SaleRequest;
import es.jonay.kb.shopsystem.model.entities.PaymentMethod;
import es.jonay.kb.shopsystem.service.CashService;
import es.jonay.kb.shopsystem.service.TicketPrinterService;
import es.jonay.kb.shopsystem.service.TradeService;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@WithMockUser(username = "admin@test", roles = "ADMIN")
class CashIntegrationTest {

    private static final String CTX = "/kiosco";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private CashService cash;
    @Autowired
    private TradeService trades;
    @MockBean
    private TicketPrinterService printer;

    private ResultActions send(String path, String body) throws Exception {
        return mvc.perform(post(CTX + path).contextPath(CTX).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode ok(String path, String body) throws Exception {
        return new ObjectMapper().readTree(send(path, body).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
    }

    private ResultActions load(String path) throws Exception {
        return mvc.perform(get(CTX + path).contextPath(CTX)).andExpect(status().isOk());
    }

    private JsonNode sell(int quantity, String method) throws Exception {
        return ok("/trade/sale", "{\"lines\":[{\"itemId\":1001,\"quantity\":%d}],\"paymentMethod\":\"%s\"}"
                .formatted(quantity, method));
    }

    @BeforeEach
    void setUp() throws Exception {
        TestDatabase.cleanShop(jdbc);
        ok("/items/", "{\"id\":1001,\"name\":\"Agua\",\"price\":1.00,\"net\":0.40,\"stock\":1000}");
    }

    @Test
    void unDiaCompletoDeCaja() throws Exception {
        load("/cash/current").andExpect(jsonPath("$.session").doesNotExist())
                .andExpect(jsonPath("$.suggestedFloat").doesNotExist());
        sell(7, "CASH"); // antes de abrir: no entra en el cierre
        ok("/cash/open", "{\"openingFloat\":50}");
        send("/cash/open", "{\"openingFloat\":50}").andExpect(status().isConflict());

        JsonNode big = sell(30, "CASH");
        sell(12, "CARD");
        JsonNode wrong = sell(5, "CASH");
        ok("/trade/" + wrong.get("id").asLong() + "/cancel", "");
        ok("/trade/" + big.get("id").asLong() + "/refund",
                "{\"lines\":[{\"lineId\":%d,\"quantity\":4}]}".formatted(big.get("lines").get(0).get("id").asLong()));
        ok("/cash/movements", "{\"type\":\"IN\",\"amount\":10,\"reason\":\"Cambio del banco\"}");
        ok("/cash/movements", "{\"type\":\"OUT\",\"amount\":25.50,\"reason\":\"Pago al panadero\"}");

        // 50 + 35 - 4 - 5 + 10 - 25,50 = 60,50
        load("/cash/current").andExpect(jsonPath("$.session.expectedCash").value(60.50))
                .andExpect(jsonPath("$.session.salesCount").value(3))
                .andExpect(jsonPath("$.session.cashSales").value(35.00))
                .andExpect(jsonPath("$.session.cashRefunds").value(4.00))
                .andExpect(jsonPath("$.session.cashCancelled").value(5.00))
                .andExpect(jsonPath("$.session.cardSales").value(12.00))
                .andExpect(jsonPath("$.session.expectedCard").value(12.00))
                .andExpect(jsonPath("$.session.movements.length()").value(2))
                .andExpect(jsonPath("$.session.movements[1].createdBy").value("admin@test"));

        JsonNode closed = ok("/cash/close", """
                {"countedCash":58.50,"countedCard":12,"nextFloat":50,"note":"Falta una moneda","print":true}""");
        assertThat(closed.get("difference").decimalValue()).isEqualByComparingTo("-2");
        assertThat(closed.get("cardDifference").decimalValue()).isEqualByComparingTo("0");
        assertThat(closed.get("closedBy").asText()).isEqualTo("admin@test");
        verify(printer).printCashSession(any(), anyString(), anyInt());

        // El cierre queda congelado aunque después se anule una venta suya; el dinero sale de la caja siguiente.
        load("/cash/current").andExpect(jsonPath("$.session").doesNotExist())
                .andExpect(jsonPath("$.suggestedFloat").value(50.00));
        ok("/cash/open", "{\"openingFloat\":50}");
        long card = jdbc.queryForObject("SELECT id FROM trades WHERE payment_method = 'CARD'", Long.class);
        ok("/trade/" + card + "/cancel", "");
        long before = jdbc.queryForObject("SELECT id FROM trades WHERE cash_session_id IS NULL", Long.class);
        ok("/trade/" + before + "/cancel", "");
        load("/cash/current").andExpect(jsonPath("$.session.expectedCash").value(43.00))
                .andExpect(jsonPath("$.session.expectedCard").value(-12.00));
        load("/cash/sessions/" + closed.get("id").asLong()).andExpect(jsonPath("$.expectedCard").value(12.00))
                .andExpect(jsonPath("$.expectedCash").value(60.50));
        load("/cash/sessions?size=1").andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].status").value("OPEN"));
        ok("/cash/close", "{\"countedCash\":43}");
    }

    @Test
    void anularUnaDevolucionDevuelveElDineroALaCaja() throws Exception {
        ok("/cash/open", "{\"openingFloat\":0}");
        JsonNode t = sell(10, "CASH");
        JsonNode r = ok("/trade/" + t.get("id").asLong() + "/refund",
                "{\"lines\":[{\"lineId\":%d,\"quantity\":4}]}".formatted(t.get("lines").get(0).get("id").asLong()));
        load("/cash/current").andExpect(jsonPath("$.session.expectedCash").value(6.00));
        ok("/trade/" + r.get("id").asLong() + "/cancel", "");
        load("/cash/current").andExpect(jsonPath("$.session.expectedCash").value(10.00));
    }

    @Test
    void datosNoValidos() throws Exception {
        send("/cash/movements", "{\"type\":\"IN\",\"amount\":1,\"reason\":\"x\"}").andExpect(status().isConflict());
        send("/cash/close", "{\"countedCash\":1}").andExpect(status().isConflict());
        send("/cash/open", "{\"openingFloat\":-1}").andExpect(status().isBadRequest());
        send("/cash/open", "{}").andExpect(status().isBadRequest());
        ok("/cash/open", "{\"openingFloat\":0}");
        send("/cash/movements", "{\"type\":\"IN\",\"amount\":0,\"reason\":\"x\"}").andExpect(status().isBadRequest());
        send("/cash/movements", "{\"type\":\"IN\",\"amount\":1}").andExpect(status().isBadRequest());
        send("/cash/movements", "{\"type\":\"ROBO\",\"amount\":1,\"reason\":\"x\"}").andExpect(status().isBadRequest());
        send("/cash/close", "{}").andExpect(status().isBadRequest());
        send("/cash/close", "{\"countedCash\":10,\"nextFloat\":11}").andExpect(status().isBadRequest());
        mvc.perform(get(CTX + "/cash/sessions/999999").contextPath(CTX)).andExpect(status().isNotFound());
    }

    @Test
    void abrirDosVecesALaVezDejaUnaSolaCaja() throws Exception {
        assertThat(race(6, () -> cash.open(new CashDtos.OpenRequest(BigDecimal.TEN)))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM cash_sessions", Integer.class)).isEqualTo(1);
    }

    /** Ninguna venta puede quedar apuntada a una caja cerrada sin estar en su total. */
    @Test
    void cerrarMientrasSeVendeNoPierdeVentas() throws Exception {
        cash.open(new CashDtos.OpenRequest(BigDecimal.ZERO));
        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch started = new CountDownLatch(5);
        List<Future<?>> jobs = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            jobs.add(pool.submit(() -> {
                for (int n = 0; n < 12; n++) {
                    trades.sell(List.of(new SaleRequest.Line(1001L, 1, null, null, null, null)), PaymentMethod.CASH);
                    started.countDown();
                }
                return null;
            }));
        }
        assertThat(started.await(30, TimeUnit.SECONDS)).isTrue();
        CashDtos.Session closed = cash.close(new CashDtos.CloseRequest(BigDecimal.ZERO, null, null, null, false));
        for (Future<?> f : jobs) {
            f.get(60, TimeUnit.SECONDS);
        }
        pool.shutdown();

        BigDecimal inSession = jdbc.queryForObject("SELECT COALESCE(SUM(total),0) FROM trades WHERE cash_session_id = ?",
                BigDecimal.class, closed.id());
        assertThat(closed.cashSales()).isEqualByComparingTo(inSession);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM trades", Integer.class)).isEqualTo(60);
    }

    private static int race(int threads, java.util.concurrent.Callable<?> action) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            results.add(pool.submit(() -> {
                go.await();
                try {
                    action.call();
                    return true;
                } catch (es.jonay.kb.shopsystem.api.exceptions.ConflictException e) {
                    return false;
                }
            }));
        }
        go.countDown();
        int ok = 0;
        for (Future<Boolean> f : results) {
            ok += f.get(30, TimeUnit.SECONDS) ? 1 : 0;
        }
        pool.shutdown();
        return ok;
    }
}
