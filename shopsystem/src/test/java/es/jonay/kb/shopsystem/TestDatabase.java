package es.jonay.kb.shopsystem;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.utility.DockerImageName;

/** MySQL 8 en Docker para los tests de integración (el mismo motor que producción). */
@TestConfiguration(proxyBeanMethods = false)
public class TestDatabase {

    @Bean
    @ServiceConnection
    MySQLContainer<?> mysql() {
        return new MySQLContainer<>(DockerImageName.parse("mysql:8.0")).withDatabaseName("shopdb")
                .withCommand("--default-time-zone=+00:00");
    }

    /** Vacía productos, ventas y cajas entre tests. */
    static void cleanShop(JdbcTemplate jdbc) {
        // En una sola conexión: SET FOREIGN_KEY_CHECKS solo vale para la suya.
        jdbc.execute((java.sql.Connection c) -> {
            try (java.sql.Statement st = c.createStatement()) {
                st.execute("SET FOREIGN_KEY_CHECKS = 0");
                for (String t : new String[] { "stock_movements", "item_price_history", "item_price_tiers", "trade_lines",
                        "trades_items", "trades", "cash_movements", "cash_sessions", "invoice_counters", "items",
                        "categories" }) {
                    st.execute("DELETE FROM " + t);
                }
                st.execute("SET FOREIGN_KEY_CHECKS = 1");
            }
            return null;
        });
    }
}
