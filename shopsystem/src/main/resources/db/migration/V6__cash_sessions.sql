-- Cierre de caja: cada sesión va de la apertura (fondo inicial) al cierre (recuento).
-- Los totales se congelan al cerrar: anular después una venta antigua no cambia cierres pasados.
CREATE TABLE `cash_sessions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `status` varchar(10) NOT NULL,
  `opened_at` datetime(6) NOT NULL,
  `opened_by` varchar(255) DEFAULT NULL,
  `opening_float` decimal(12,2) NOT NULL,
  `closed_at` datetime(6) DEFAULT NULL,
  `closed_by` varchar(255) DEFAULT NULL,
  `sales_count` int DEFAULT NULL,
  `cash_sales` decimal(12,2) DEFAULT NULL,
  `card_sales` decimal(12,2) DEFAULT NULL,
  `cash_refunds` decimal(12,2) DEFAULT NULL,
  `card_refunds` decimal(12,2) DEFAULT NULL,
  `cash_cancelled` decimal(12,2) DEFAULT NULL,
  `card_cancelled` decimal(12,2) DEFAULT NULL,
  `movements_in` decimal(12,2) DEFAULT NULL,
  `movements_out` decimal(12,2) DEFAULT NULL,
  `expected_cash` decimal(12,2) DEFAULT NULL,
  `counted_cash` decimal(12,2) DEFAULT NULL,
  `expected_card` decimal(12,2) DEFAULT NULL,
  `counted_card` decimal(12,2) DEFAULT NULL,
  `next_float` decimal(12,2) DEFAULT NULL,
  `note` varchar(500) DEFAULT NULL,
  -- 1 mientras está abierta y NULL al cerrar: el índice único impide dos cajas abiertas a la vez.
  `open_key` int GENERATED ALWAYS AS (CASE WHEN `status` = 'OPEN' THEN 1 ELSE NULL END) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cash_session_open` (`open_key`),
  KEY `idx_cash_sessions_opened` (`opened_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Dinero que entra o sale del cajón sin ser una venta (cambio, pago a un proveedor, retirada...).
CREATE TABLE `cash_movements` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `type` varchar(10) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `reason` varchar(255) NOT NULL,
  `created_at` datetime(6) NOT NULL,
  `created_by` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cash_movements_session` (`session_id`),
  CONSTRAINT `fk_cash_movements_session` FOREIGN KEY (`session_id`) REFERENCES `cash_sessions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- cash_session_id: caja abierta al vender. cancel_session_id: caja abierta al anular (el dinero
-- sale de esa caja, aunque la venta fuera de otra ya cerrada). NULL = no había caja abierta.
ALTER TABLE `trades`
  ADD COLUMN `cash_session_id` bigint DEFAULT NULL,
  ADD COLUMN `cancel_session_id` bigint DEFAULT NULL,
  ADD KEY `idx_trades_cash_session` (`cash_session_id`),
  ADD KEY `idx_trades_cancel_session` (`cancel_session_id`);
