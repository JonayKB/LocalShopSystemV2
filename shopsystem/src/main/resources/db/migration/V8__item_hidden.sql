-- «Borrar» un producto desde el panel: deja de salir al vender, pero no se elimina nada (sus ventas,
-- precios y movimientos de stock siguen ahí) y se puede recuperar.
ALTER TABLE `items` ADD COLUMN `hidden` bit(1) NOT NULL DEFAULT b'0';
