import { SitePage } from '../models/Site';

/**
 * Contenido de partida de la web: el mismo con el que se crea la base de datos
 * (V7__site_sections.sql; un test comprueba que coinciden). Solo se ve si el servidor no
 * responde y el navegador no guarda la última versión. Para cambiar la web, usa el panel.
 */
export const DEFAULT_SITE: SitePage = {
  header: {
    subtitle: 'Fotocopias, plantas, regalos y recuerdos de Canarias. Descubre todas las novedades de nuestras secciones.',
    location: 'Puerto de la Cruz, Tenerife · Enfrente del Jardín Botánico',
    sectionsTitle: 'Novedades y secciones',
  },
  sections: [
    {
      icon: 'sparkles',
      title: 'Artículos Novedad',
      tag: 'Novedad',
      lines: [
        { text: 'Cromos Liga Reposición', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'sprout',
      title: 'Plantas y semillas',
      lines: [
        { text: 'Novedades en plantas disponibles en macetas M11, M12 y M13', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'candy',
      title: 'Momentos dulces',
      lines: [
        { text: 'Disfruta de tus chocolatinas de siempre', style: 'NORMAL' },
        { text: '¡NOVEDAD! SNIKERS CREAMY', style: 'HIGHLIGHT' },
      ],
      images: [],
    },
    {
      icon: 'ice-cream',
      title: 'Helados',
      tag: 'Producto ecológico',
      lines: [
        { text: 'Helados Kalise y Palettas', style: 'NORMAL' },
      ],
      note: 'Palettas, ¡los helados más buscados del planeta!',
      images: [],
    },
    {
      icon: 'coffee',
      title: 'Pausa para el café',
      lines: [
        { text: 'Disponemos de café para llevar a elegir entre: café solo, cortado, descafeinado, capuccino y chocolate', style: 'NORMAL' },
        { text: '¡Todo de la marca Nescafé, con la calidad de siempre!', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'mail',
      title: 'Souvenirs',
      lines: [
        { text: 'Amplia gama de postales de distintos tamaños y modelos', style: 'NORMAL' },
        { text: 'Postal arena, postal estándar, postal cuadrada, postal apaisada', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'magnet',
      title: 'Imanes',
      lines: [
        { text: 'Gran muestrario de imanes relieve con acabados brillantes', style: 'NORMAL' },
        { text: 'Novedades en imanes con imágenes de las islas y el Puerto de la Cruz. Acabado brillante/mate. Un detalle espectacular como recuerdo.', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'shopping-bag',
      title: 'El Rincón de POPO',
      lines: [
        { text: 'Totebag, sombreros, gorras, toallas, tazas, abanicos, posavasos, etc.', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'palmtree',
      title: 'COCOS',
      lines: [
        { text: '¡Al mejor precio!', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'palette',
      title: 'Artículos de newys',
      lines: [
        { text: 'El arte en tu ropa', style: 'NORMAL' },
        { text: 'Gorras, camisas, totebag, tazas… un sinfín de artículos con imágenes únicas. El arte canario plasmado en artículos de recuerdo.', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'gem',
      title: 'Milena',
      lines: [
        { text: 'Amplia gama de pulseras y tobilleras', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'mountain',
      title: 'Pulseras Volcánicas',
      lines: [
        { text: 'Pulseras volcánicas, chakra, zodiacos, olivina…', style: 'NORMAL' },
        { text: 'Amplio surtido de pulseras de Canarias, elige la tuya', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'store',
      title: 'Pequeño Bazar',
      lines: [
        { text: 'Disponemos de artículos de necesidad. Pregunta por lo que necesites', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'printer',
      title: 'Fotocopias',
      lines: [
        { text: 'Servicio de impresión en A4 y A3 Blanco y Negro y COLOR.', style: 'NORMAL' },
        { text: 'Plastificados y encuadernaciones', style: 'NORMAL' },
        { text: 'Imprime tus BONO para regalo aquí', style: 'NORMAL' },
        { text: 'kbotanico@gmail.com', style: 'SUB', link: 'mailto:kbotanico@gmail.com' },
      ],
      images: [],
    },
    {
      icon: 'box',
      title: 'Impresión 3D',
      lines: [
        { text: 'Servicio de impresión 3D, distintos tamaños y colores. Alta calidad, productos de confianza.', style: 'NORMAL' },
        { text: 'Haz tus encargos personalizados.', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'book',
      title: 'Libros de Canarias',
      lines: [
        { text: 'Surtido de libros de Canarias, desde guías de Tenerife hasta literatura, gastronomía, flora y fauna (algunos bajo pedido)', style: 'NORMAL' },
        { text: 'Calendarios de pared y sobremesa', style: 'NORMAL' },
      ],
      images: [],
    },
    {
      icon: 'flame',
      title: 'La tienda de Maca',
      tag: 'Artesanal',
      lines: [
        { text: 'Jabones artesanales, waxmell, velas aromáticas…', style: 'NORMAL' },
        { text: 'Deleita tus sentidos con los olores de los productos artesanales de la trastienda de Maca', style: 'NORMAL' },
        { text: 'Disponible en Kiosco Botanico', style: 'NORMAL' },
      ],
      images: [],
    },
  ],
};
