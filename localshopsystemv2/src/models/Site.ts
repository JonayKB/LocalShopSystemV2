export type LineStyle = 'NORMAL' | 'HIGHLIGHT' | 'SUB';

export type SectionLine = { text: string; style: LineStyle; link?: string | null };

/** link: a dónde lleva pulsar la foto; sin él, no hace nada. */
export type SectionImage = { name: string; caption?: string | null; link?: string | null };

export type SiteSection = {
  id?: number;
  title: string;
  tag?: string | null;
  /** Clave de utils/sectionIcons. */
  icon: string;
  lines: SectionLine[];
  note?: string | null;
  images: SectionImage[];
  visible?: boolean;
};

export type SiteHeader = {
  subtitle: string;
  location: string;
  sectionsTitle: string;
  /** Foto de la portada; sin ella se dibuja la hoja. */
  image?: string | null;
};

/** Contenido editable de la web pública. */
export type SitePage = { header: SiteHeader; sections: SiteSection[] };
