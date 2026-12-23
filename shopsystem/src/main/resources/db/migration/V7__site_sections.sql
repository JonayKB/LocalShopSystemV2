-- Secciones de la web pública, editables desde el panel. Se cargan con el contenido que hasta
-- ahora estaba escrito en el código: al desplegar, la web se ve exactamente igual.
--
-- content: JSON [{"text","style":"NORMAL|HIGHLIGHT|SUB","link"}]   images: JSON [{"name","caption"}]
CREATE TABLE `site_sections` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `title` varchar(120) NOT NULL,
  `tag` varchar(60) DEFAULT NULL,
  `icon` varchar(40) NOT NULL,
  `content` text NOT NULL,
  `note` varchar(500) DEFAULT NULL,
  `images` text NOT NULL,
  `visible` bit(1) NOT NULL DEFAULT b'1',
  `position` int NOT NULL DEFAULT 0,
  `updated_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_site_sections_position` (`position`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Textos de la cabecera de la portada (una sola fila, id = 1).
CREATE TABLE `site_header` (
  `id` bigint NOT NULL,
  `subtitle` varchar(400) NOT NULL,
  `location` varchar(160) NOT NULL,
  `sections_title` varchar(120) NOT NULL,
  `image` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `site_header` (`id`, `subtitle`, `location`, `sections_title`) VALUES
(1, 'Fotocopias, plantas, regalos y recuerdos de Canarias. Descubre todas las novedades de nuestras secciones.',
 'Puerto de la Cruz, Tenerife · Enfrente del Jardín Botánico', 'Novedades y secciones');

INSERT INTO `site_sections` (`position`, `icon`, `title`, `tag`, `content`, `note`, `images`, `updated_at`) VALUES
(1, 'sparkles', 'Artículos Novedad', 'Novedad',
 '[{"text":"Cromos Liga Reposición","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(2, 'sprout', 'Plantas y semillas', NULL,
 '[{"text":"Novedades en plantas disponibles en macetas M11, M12 y M13","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(3, 'candy', 'Momentos dulces', NULL,
 '[{"text":"Disfruta de tus chocolatinas de siempre","style":"NORMAL"},{"text":"¡NOVEDAD! SNIKERS CREAMY","style":"HIGHLIGHT"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(4, 'ice-cream', 'Helados', 'Producto ecológico',
 '[{"text":"Helados Kalise y Palettas","style":"NORMAL"}]', 'Palettas, ¡los helados más buscados del planeta!', '[]', UTC_TIMESTAMP(6)),
(5, 'coffee', 'Pausa para el café', NULL,
 '[{"text":"Disponemos de café para llevar a elegir entre: café solo, cortado, descafeinado, capuccino y chocolate","style":"NORMAL"},{"text":"¡Todo de la marca Nescafé, con la calidad de siempre!","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(6, 'mail', 'Souvenirs', NULL,
 '[{"text":"Amplia gama de postales de distintos tamaños y modelos","style":"NORMAL"},{"text":"Postal arena, postal estándar, postal cuadrada, postal apaisada","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(7, 'magnet', 'Imanes', NULL,
 '[{"text":"Gran muestrario de imanes relieve con acabados brillantes","style":"NORMAL"},{"text":"Novedades en imanes con imágenes de las islas y el Puerto de la Cruz. Acabado brillante/mate. Un detalle espectacular como recuerdo.","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(8, 'shopping-bag', 'El Rincón de POPO', NULL,
 '[{"text":"Totebag, sombreros, gorras, toallas, tazas, abanicos, posavasos, etc.","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(9, 'palmtree', 'COCOS', NULL,
 '[{"text":"¡Al mejor precio!","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(10, 'palette', 'Artículos de newys', NULL,
 '[{"text":"El arte en tu ropa","style":"NORMAL"},{"text":"Gorras, camisas, totebag, tazas… un sinfín de artículos con imágenes únicas. El arte canario plasmado en artículos de recuerdo.","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(11, 'gem', 'Milena', NULL,
 '[{"text":"Amplia gama de pulseras y tobilleras","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(12, 'mountain', 'Pulseras Volcánicas', NULL,
 '[{"text":"Pulseras volcánicas, chakra, zodiacos, olivina…","style":"NORMAL"},{"text":"Amplio surtido de pulseras de Canarias, elige la tuya","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(13, 'store', 'Pequeño Bazar', NULL,
 '[{"text":"Disponemos de artículos de necesidad. Pregunta por lo que necesites","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(14, 'printer', 'Fotocopias', NULL,
 '[{"text":"Servicio de impresión en A4 y A3 Blanco y Negro y COLOR.","style":"NORMAL"},{"text":"Plastificados y encuadernaciones","style":"NORMAL"},{"text":"Imprime tus BONO para regalo aquí","style":"NORMAL"},{"text":"kbotanico@gmail.com","style":"SUB","link":"mailto:kbotanico@gmail.com"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(15, 'box', 'Impresión 3D', NULL,
 '[{"text":"Servicio de impresión 3D, distintos tamaños y colores. Alta calidad, productos de confianza.","style":"NORMAL"},{"text":"Haz tus encargos personalizados.","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(16, 'book', 'Libros de Canarias', NULL,
 '[{"text":"Surtido de libros de Canarias, desde guías de Tenerife hasta literatura, gastronomía, flora y fauna (algunos bajo pedido)","style":"NORMAL"},{"text":"Calendarios de pared y sobremesa","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6)),
(17, 'flame', 'La tienda de Maca', 'Artesanal',
 '[{"text":"Jabones artesanales, waxmell, velas aromáticas…","style":"NORMAL"},{"text":"Deleita tus sentidos con los olores de los productos artesanales de la trastienda de Maca","style":"NORMAL"},{"text":"Disponible en Kiosco Botanico","style":"NORMAL"}]', NULL, '[]', UTC_TIMESTAMP(6));
