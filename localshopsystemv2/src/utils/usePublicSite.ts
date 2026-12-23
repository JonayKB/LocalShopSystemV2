import { useEffect, useState } from 'react';
import { SitePage } from '../models/Site';
import SiteRepository from '../repositories/SiteRepository';
import { DEFAULT_SITE } from './siteDefaults';

const CACHE_KEY = 'kiosco.site.v1';
const REFRESH_MS = 30_000;

const isPage = (p: unknown): p is SitePage => {
  const v = p as SitePage | null;
  return !!v && typeof v.header?.subtitle === 'string' && Array.isArray(v.sections)
    && v.sections.every(s => typeof s?.title === 'string' && Array.isArray(s.lines) && Array.isArray(s.images));
};

function cached(): SitePage | null {
  try {
    const page = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return isPage(page) ? page : null;
  } catch {
    return null;
  }
}

/**
 * Contenido de la web, siempre al día: se vuelve a pedir cada 30 s y al volver a la pestaña.
 * Mientras llega se enseña la última versión vista (null si es la primera visita, para no pintar
 * textos antiguos que cambien un instante después). Si el servidor no responde, el de partida.
 */
export function usePublicSite(): SitePage | null {
  const [site, setSite] = useState<SitePage | null>(cached);

  useEffect(() => {
    let alive = true;
    let last = JSON.stringify(cached());
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      SiteRepository.getPublic()
        .then(page => {
          if (!alive) return;
          if (!isPage(page)) throw new Error('Respuesta no válida');
          const key = JSON.stringify(page);
          if (key === last) return; // sin cambios: no se repiten las animaciones
          last = key;
          setSite(page);
          try {
            localStorage.setItem(CACHE_KEY, key);
          } catch {
            /* sin almacenamiento */
          }
        })
        .catch(() => { if (alive) setSite(prev => prev ?? DEFAULT_SITE); });
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return site;
}
