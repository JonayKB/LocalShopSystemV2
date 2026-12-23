-- Ventas: idempotencia, descuentos, devoluciones parciales, precio por cantidad y botones rápidos.

-- client_request_id: identificador que genera la caja para cada cobro. Si la petición se repite
-- (se cortó la conexión), el servidor devuelve la venta que ya guardó en vez de crear otra.
-- client_request_hash: huella de lo que se pidió, para detectar que se repite con otro contenido.
-- refund_of_id: si no es NULL, este documento es una devolución (importes negativos) de esa venta.
ALTER TABLE `trades`
  ADD COLUMN `client_request_id` varchar(64) DEFAULT NULL,
  ADD COLUMN `client_request_hash` varchar(64) DEFAULT NULL,
  ADD COLUMN `refund_of_id` bigint DEFAULT NULL,
  ADD COLUMN `refund_reason` varchar(255) DEFAULT NULL,
  ADD COLUMN `discount_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  ADD UNIQUE KEY `uk_trade_client_request` (`client_request_id`),
  ADD KEY `idx_trades_refund_of` (`refund_of_id`),
  ADD CONSTRAINT `fk_trades_refund_of` FOREIGN KEY (`refund_of_id`) REFERENCES `trades` (`id`);

-- Siempre se cumple: line_total = unit_price * quantity - discount.
-- list_price: precio de la ficha al vender (unit_price puede ser menor por precio por cantidad).
-- discount: ahorro por pack + descuento de la línea + su parte del descuento de toda la venta.
ALTER TABLE `trade_lines`
  ADD COLUMN `list_price` decimal(12,2) DEFAULT NULL,
  ADD COLUMN `discount` decimal(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `refund_of_line_id` bigint DEFAULT NULL,
  ADD KEY `idx_trade_lines_refund_of` (`refund_of_line_id`);

-- Precio por cantidad. kind:
--   UNIT  desde min_quantity unidades, todas salen a `price` cada una (fotocopias: desde 10, a 0,08).
--   PACK  cada min_quantity unidades cuestan `price` en total (imanes: 3 por 10 €).
CREATE TABLE `item_price_tiers` (
  `item_id` bigint NOT NULL,
  `min_quantity` int NOT NULL,
  `kind` varchar(10) NOT NULL,
  `price` decimal(10,2) NOT NULL,
  PRIMARY KEY (`item_id`, `min_quantity`),
  CONSTRAINT `fk_price_tiers_item` FOREIGN KEY (`item_id`) REFERENCES `items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Botones rápidos de «Nueva venta»: posición (menor = antes). NULL = no es botón rápido.
ALTER TABLE `items` ADD COLUMN `quick_position` int DEFAULT NULL;
