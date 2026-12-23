import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomeScreen from './HomeScreen';
import SiteRepository from '../repositories/SiteRepository';
import NewsRepository from '../repositories/NewsRepository';
import { DEFAULT_SITE } from '../utils/siteDefaults';
import { SECTION_ICONS } from '../utils/sectionIcons';
import { fromLink, toLink } from '../utils/links';

const show = () => render(<MemoryRouter><HomeScreen /></MemoryRouter>);

describe('Portada', () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom no lo trae y framer-motion lo usa para animar al hacer scroll
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(NewsRepository, 'getPublished').mockResolvedValue([]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test('sin servidor se ve como siempre', async () => {
    vi.spyOn(SiteRepository, 'getPublic').mockRejectedValue(new Error());
    show();
    expect(await screen.findByText('17 secciones')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'La tienda de Maca' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'kbotanico@gmail.com' })).toHaveAttribute('href', 'mailto:kbotanico@gmail.com');
    expect(screen.getByRole('img', { name: 'Ilustración de una hoja' })).toBeInTheDocument();
  });

  test('pinta lo que se haya puesto en el panel, con fotos y enlaces, y lo recuerda', async () => {
    const page = {
      header: { subtitle: 'Abrimos en agosto', location: 'Aquí', sectionsTitle: 'Qué tenemos', image: 'fachada.jpg' },
      sections: [{ id: 5, title: 'Imanes', tag: 'Oferta', icon: 'magnet', note: null, visible: true,
        lines: [{ text: 'Míralos', style: 'HIGHLIGHT' as const, link: 'https://example.com' }],
        images: [{ name: 'iman.jpg', caption: 'El drago', link: 'https://example.com/drago' }, { name: 'otro.jpg', caption: 'El Teide' }] }],
    };
    const api = vi.spyOn(SiteRepository, 'getPublic').mockResolvedValue(page);
    const first = show();
    expect(await screen.findByText('1 sección')).toBeInTheDocument();
    expect(screen.getByText('Qué tenemos')).toBeInTheDocument();
    expect(screen.getByAltText('El drago')).toHaveAttribute('src', expect.stringContaining('images/iman.jpg'));
    // la foto con enlace lleva a él; la que no tiene no se puede pulsar
    expect(screen.getByAltText('El drago').closest('a')).toHaveAttribute('href', 'https://example.com/drago');
    expect(screen.getByAltText('El Teide').closest('a')).toBeNull();
    expect(screen.getByRole('link', { name: 'Míralos' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('img', { name: 'Ilustración de una hoja' })).not.toBeInTheDocument();
    first.unmount();

    api.mockRejectedValue(new Error()); // el servidor no responde: la última versión vista, no la de partida
    show();
    expect(screen.getByText('Abrimos en agosto')).toBeInTheDocument();
  });
});

test('el contenido de partida coincide con el que crea la base de datos', () => {
  const sql = readFileSync(resolve(process.cwd(), '../shopsystem/src/main/resources/db/migration/V7__site_sections.sql'), 'utf8');
  const text = (v: string) => (v === 'NULL' ? undefined : v.slice(1, -1));
  const rows = [...sql.matchAll(/\((\d+), '([^']*)', '([^']*)', (NULL|'[^']*'),\s*'(\[.*?\])', (NULL|'[^']*'), '\[\]'/g)];
  expect(rows.map(r => ({ icon: r[2], title: r[3], tag: text(r[4]), lines: JSON.parse(r[5]), note: text(r[6]), images: [] })))
    .toEqual(DEFAULT_SITE.sections.map(s => ({ tag: undefined, note: undefined, ...s })));
  Object.values(DEFAULT_SITE.header).forEach(v => expect(sql).toContain(`'${v}'`));
  DEFAULT_SITE.sections.forEach(s => expect(SECTION_ICONS).toHaveProperty([s.icon]));
});

test('enlaces escritos sin prefijo', () => {
  expect(['ana@kiosco.es', '922 38 00 00', 'www.kiosco.es/x', 'http://a.es', ''].map(toLink))
    .toEqual(['mailto:ana@kiosco.es', 'tel:922380000', 'https://www.kiosco.es/x', 'http://a.es', '']);
  expect(fromLink('mailto:ana@kiosco.es')).toBe('ana@kiosco.es');
});
