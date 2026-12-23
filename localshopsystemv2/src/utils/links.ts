/** Lo que escribe el usuario (correo, teléfono o web) convertido en enlace. Vacío = sin enlace. */
export function toLink(text: string): string {
  const t = text.trim();
  if (!t || /^(https?:\/\/|mailto:|tel:)/i.test(t)) return t;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return `mailto:${t}`;
  if (/^\+?[\d\s().-]{6,}$/.test(t)) return `tel:${t.replace(/[\s().-]/g, '')}`;
  return `https://${t}`;
}

/** Al revés, para editarlo sin prefijos técnicos. */
export const fromLink = (link: string | null | undefined): string => (link ?? '').replace(/^(mailto:|tel:)/i, '');
