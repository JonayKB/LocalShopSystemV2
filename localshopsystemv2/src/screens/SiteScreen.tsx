import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ExternalLink, Eye, EyeOff, GripVertical, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ModalPortal from '../components/ModalPortal';
import ImageRespository from '../repositories/ImageRepository';
import SiteRepository from '../repositories/SiteRepository';
import { LineStyle, SectionImage, SiteHeader, SitePage, SiteSection } from '../models/Site';
import { errorMessage } from '../utils/api';
import { showConfirm } from '../utils/dialogs';
import { fromLink, toLink } from '../utils/links';
import { SECTION_ICONS, sectionIcon } from '../utils/sectionIcons';

const MAX_LINES = 20;
const MAX_IMAGES = 12;
const IMAGE_TYPES = 'image/png,image/jpeg,image/gif,image/webp';

const EMPTY: SiteSection = { title: '', tag: '', icon: 'sparkles', lines: [{ text: '', style: 'NORMAL' }], note: '', images: [], visible: true };

/** Sube una foto con un nombre propio: el del móvil ("IMG_0001.jpg") se repite. */
const upload = (file: File): Promise<string> => {
    const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
    const name = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    return new ImageRespository().uploadImage(new File([file], name, { type: file.type }));
};

/** Contenido de la web pública: cabecera y secciones de la portada. */
const SiteScreen = () => {
    const [page, setPage] = useState<SitePage | null>(null);
    const [editing, setEditing] = useState<SiteSection | null>(null);
    const [editingHeader, setEditingHeader] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const savedOrder = useRef('');
    const sections = page?.sections ?? [];
    const latest = useRef(sections);
    latest.current = sections;

    const load = useCallback(async () => {
        try {
            const p = await new SiteRepository().getAll();
            savedOrder.current = p.sections.map(s => s.id).join(',');
            setPage(p);
        } catch (e) {
            setError(errorMessage(e, 'No se pudieron cargar las secciones.'));
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const setSections = (next: SiteSection[]) => setPage(prev => prev && { ...prev, sections: next });

    const persistOrder = async (list: SiteSection[]) => {
        const ids = list.map(s => s.id as number);
        if (ids.join(',') === savedOrder.current) return;
        try {
            await new SiteRepository().reorder(ids);
            savedOrder.current = ids.join(',');
            setError(null);
        } catch (e) {
            await load();
            setError(errorMessage(e, 'No se pudo guardar el orden.'));
        }
    };

    const moveBy = (s: SiteSection, delta: number) => {
        const from = sections.indexOf(s);
        const to = from + delta;
        if (to < 0 || to >= sections.length) return;
        const next = [...sections];
        next.splice(to, 0, next.splice(from, 1)[0]);
        setSections(next);
        persistOrder(next);
    };

    const run = async (action: () => Promise<unknown>, fallback: string) => {
        setError(null);
        try {
            await action();
            await load();
        } catch (e) {
            setError(errorMessage(e, fallback));
        }
    };

    const remove = async (s: SiteSection) => {
        const accepted = await showConfirm(`¿Borrar «${s.title}»?`, {
            message: 'No se puede deshacer. Si solo quieres quitarla un tiempo, mejor ocúltala.',
            confirmLabel: 'Borrar sección',
        });
        if (accepted) {
            run(() => new SiteRepository().deleteSection(s.id as number), 'No se pudo borrar la sección.');
        }
    };

    return (
        <>
            <PageHeader
                eyebrow="Web pública"
                title="Secciones web"
                sub="Lo que ven los clientes en la portada, en este mismo orden. Cambia textos, icono y fotos, oculta lo que no toque ahora o añade secciones nuevas."
                actions={
                    <>
                        <a className="btn" href="/" target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Ver la web</a>
                        <button className="btn btn-primary" onClick={() => setEditing({ ...EMPTY })} disabled={!page}>
                            <Plus size={17} /> Nueva sección
                        </button>
                    </>
                }
            />
            {error && <div className="cart-error" role="alert">{error}</div>}
            {!page ? (
                !error && <div className="skeleton" style={{ height: 240 }} aria-busy="true" />
            ) : (
                <>
                    <section className="card card-pad site-header-card">
                        {page.header.image && <img src={ImageRespository.url(page.header.image, 320)} alt="" />}
                        <div>
                            <h2 className="section-title">Cabecera</h2>
                            <p>{page.header.subtitle}</p>
                            <p className="muted">{page.header.location}</p>
                        </div>
                        <button className="btn btn-sm" onClick={() => setEditingHeader(true)} aria-label="Editar cabecera">
                            <Pencil size={14} /> Editar
                        </button>
                    </section>
                    <section className="card card-pad">
                        <h2 className="section-title">{page.header.sectionsTitle}</h2>
                        {sections.length === 0 && <p className="page-sub">No hay secciones. Crea la primera con «Nueva sección».</p>}
                        <Reorder.Group axis="y" values={sections} onReorder={setSections} className="news-list" as="div">
                            {sections.map(s => (
                                <SectionRow
                                    key={s.id}
                                    section={s}
                                    onDrop={() => persistOrder(latest.current)}
                                    onMove={d => moveBy(s, d)}
                                    onToggle={() => run(() => new SiteRepository().saveSection({ ...s, visible: s.visible === false }), 'No se pudo cambiar la visibilidad.')}
                                    onEdit={() => setEditing(s)}
                                    onDelete={() => remove(s)}
                                />
                            ))}
                        </Reorder.Group>
                    </section>
                </>
            )}
            {editing && (
                <SectionModal draft={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setError(null); load(); }} />
            )}
            {editingHeader && page && (
                <HeaderModal header={page.header} onClose={() => setEditingHeader(false)} onSaved={() => { setEditingHeader(false); setError(null); load(); }} />
            )}
        </>
    );
};

type RowProps = {
    section: SiteSection;
    onDrop: () => void;
    onMove: (delta: number) => void;
    onToggle: () => void;
    onEdit: () => void;
    onDelete: () => void;
};

const SectionRow = ({ section: s, onDrop, onMove, onToggle, onEdit, onDelete }: RowProps) => {
    const controls = useDragControls();
    const Icon = sectionIcon(s.icon);
    const hidden = s.visible === false;
    return (
        <Reorder.Item value={s} as="div" dragListener={false} dragControls={controls} onDragEnd={onDrop}
            className={`news-row site-row ${hidden ? 'is-hidden' : ''}`}
            whileDrag={{ scale: 1.01, boxShadow: '0 12px 32px rgba(0,0,0,0.12)', zIndex: 2 }}>
            <button type="button" className="news-handle" title="Arrastra para cambiar el orden"
                aria-label={`Mover ${s.title}. Arrastra o usa las flechas arriba y abajo.`}
                onPointerDown={e => { e.preventDefault(); controls.start(e); }}
                onKeyDown={e => {
                    if (e.key === 'ArrowUp') { e.preventDefault(); onMove(-1); }
                    if (e.key === 'ArrowDown') { e.preventDefault(); onMove(1); }
                }}>
                <GripVertical size={18} />
            </button>
            {s.images[0]
                ? <img src={ImageRespository.url(s.images[0].name, 160)} alt="" loading="lazy" draggable={false} />
                : <span className="site-row-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.7} /></span>}
            <div className="news-row-text">
                <strong>{s.title}</strong>
                <span className="news-row-meta">
                    {s.tag && <span className="news-badge is-featured">{s.tag}</span>}
                    {hidden && <span className="news-badge">Oculta</span>}
                    {s.images.length > 0 && (s.images.length === 1 ? '1 foto' : `${s.images.length} fotos`)}
                </span>
                <p>{s.lines.map(l => l.text).join(' · ')}</p>
            </div>
            <div className="news-row-actions">
                <button className="btn btn-sm" onClick={onToggle} aria-label={`${hidden ? 'Mostrar' : 'Ocultar'} ${s.title}`}>
                    {hidden ? <><Eye size={14} /> Mostrar</> : <><EyeOff size={14} /> Ocultar</>}
                </button>
                <button className="btn btn-sm" onClick={onEdit} aria-label={`Editar ${s.title}`}><Pencil size={14} /> Editar</button>
                <button className="btn btn-sm btn-danger" onClick={onDelete} aria-label={`Borrar ${s.title}`}><Trash2 size={14} /></button>
            </div>
        </Reorder.Item>
    );
};

/** Ventana con formulario: título, error, guardar y cancelar. */
const FormModal = ({ title, submitLabel, busy, error, onClose, onSubmit, children }: {
    title: string;
    submitLabel: string;
    busy: boolean;
    error: string | null;
    onClose: () => void;
    onSubmit: () => void;
    children: React.ReactNode;
}) => (
    <ModalPortal>
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
            <form className="modal-card" style={{ maxWidth: 720 }} onSubmit={e => { e.preventDefault(); if (!busy) onSubmit(); }}>
                <button className="btn-icon modal-close" onClick={onClose} aria-label="Cerrar" type="button"><X size={18} strokeWidth={2} /></button>
                <h2>{title}</h2>
                {children}
                {error && <div className="cart-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
                <div className="modal-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Un momento…' : submitLabel}</button>
                </div>
            </form>
        </div>
    </ModalPortal>
);

type SectionModalProps = { draft: SiteSection; onClose: () => void; onSaved: () => void };

const SectionModal = ({ draft, onClose, onSaved }: SectionModalProps) => {
    /** Los enlaces de las fotos se editan sin mailto: ni tel:, igual que los de los textos. */
    const [s, setS] = useState<SiteSection>(() => ({ ...draft, images: draft.images.map(i => ({ ...i, link: fromLink(i.link) })) }));
    /** Enlaces tal como se escriben, sin mailto: ni tel:. */
    const [links, setLinks] = useState(draft.lines.map(l => fromLink(l.link)));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const isNew = draft.id === undefined;
    const set = (change: Partial<SiteSection>) => setS(prev => ({ ...prev, ...change }));

    const setLine = (i: number, change: Partial<SiteSection['lines'][number]>) =>
        set({ lines: s.lines.map((l, k) => (k === i ? { ...l, ...change } : l)) });
    const moveLine = (i: number, delta: number) => {
        const swap = <T,>(list: T[]): T[] => {
            const next = [...list];
            [next[i], next[i + delta]] = [next[i + delta], next[i]];
            return next;
        };
        set({ lines: swap(s.lines) });
        setLinks(swap);
    };

    const addPhotos = async (files: FileList | null) => {
        if (!files?.length) return;
        const chosen = Array.from(files).slice(0, MAX_IMAGES - s.images.length);
        setBusy(true);
        setError(files.length > chosen.length ? `Caben ${MAX_IMAGES} fotos por sección: el resto no se ha añadido.` : null);
        try {
            for (const file of chosen) {
                const name = await upload(file);
                setS(prev => ({ ...prev, images: [...prev.images, { name }] }));
            }
        } catch (e) {
            setError(errorMessage(e, 'No se pudo subir la foto. Tiene que ser PNG, JPG, GIF o WEBP, de 10 MB como máximo.'));
        } finally {
            setBusy(false);
        }
    };
    const setImage = (i: number, change: Partial<SectionImage>) =>
        set({ images: s.images.map((img, k) => (k === i ? { ...img, ...change } : img)) });
    const moveImage = (i: number, delta: number) => {
        const next = [...s.images];
        [next[i], next[i + delta]] = [next[i + delta], next[i]];
        set({ images: next });
    };

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            await new SiteRepository().saveSection({
                ...s,
                lines: s.lines.map((l, i) => ({ ...l, link: toLink(links[i] ?? '') || null })),
                images: s.images.map(i => ({ ...i, link: toLink(i.link ?? '') || null })),
            });
            onSaved();
        } catch (e) {
            setError(errorMessage(e, 'No se pudo guardar la sección. Inténtalo de nuevo.'));
            setBusy(false);
        }
    };

    return (
        <FormModal title={isNew ? 'Nueva sección' : 'Editar sección'} submitLabel="Guardar sección" busy={busy} error={error} onClose={onClose} onSubmit={save}>
            <div className="form-grid">
                <div className="field">
                    <label htmlFor="section-title">Título</label>
                    <input className="input" id="section-title" value={s.title} required maxLength={120} autoFocus onChange={e => set({ title: e.target.value })} />
                </div>
                <div className="field">
                    <label htmlFor="section-tag">Etiqueta (opcional)</label>
                    <input className="input" id="section-tag" value={s.tag ?? ''} maxLength={60} placeholder="Ej.: Novedad" onChange={e => set({ tag: e.target.value })} />
                </div>
                <div className="field span-2">
                    <span className="label">Icono</span>
                    <div className="icon-picker" role="radiogroup" aria-label="Icono de la sección">
                        {Object.entries(SECTION_ICONS).map(([slug, { icon: Icon, label }]) => (
                            <button key={slug} type="button" role="radio" aria-checked={s.icon === slug} aria-label={label} title={label}
                                className={s.icon === slug ? 'is-active' : ''} onClick={() => set({ icon: slug })}>
                                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                            </button>
                        ))}
                    </div>
                </div>
                <div className="field span-2">
                    <span className="label">Textos</span>
                    {s.lines.map((l, i) => (
                        <div className="site-line" key={i}>
                            <textarea className="textarea" rows={2} maxLength={500} value={l.text} aria-label={`Texto ${i + 1}`}
                                onChange={e => setLine(i, { text: e.target.value })} />
                            <select className="select" value={l.style} aria-label={`Estilo del texto ${i + 1}`}
                                onChange={e => setLine(i, { style: e.target.value as LineStyle })}>
                                <option value="NORMAL">Normal</option>
                                <option value="HIGHLIGHT">Destacado</option>
                                <option value="SUB">Con sangría</option>
                            </select>
                            <input className="input" value={links[i] ?? ''} maxLength={480} placeholder="Enlace: correo, teléfono o web (opcional)"
                                aria-label={`Enlace del texto ${i + 1}`}
                                onChange={e => { const v = e.target.value; setLinks(prev => s.lines.map((_, k) => (k === i ? v : prev[k] ?? ''))); }} />
                            <div className="site-line-actions">
                                <button type="button" className="btn-icon" disabled={i === 0} onClick={() => moveLine(i, -1)} aria-label={`Subir el texto ${i + 1}`}><ArrowUp size={15} /></button>
                                <button type="button" className="btn-icon" disabled={i === s.lines.length - 1} onClick={() => moveLine(i, 1)} aria-label={`Bajar el texto ${i + 1}`}><ArrowDown size={15} /></button>
                                <button type="button" className="btn-icon" aria-label={`Quitar el texto ${i + 1}`}
                                    onClick={() => { set({ lines: s.lines.filter((_, k) => k !== i) }); setLinks(prev => prev.filter((_, k) => k !== i)); }}><Trash2 size={15} /></button>
                            </div>
                        </div>
                    ))}
                    {s.lines.length < MAX_LINES && (
                        <button type="button" className="btn btn-sm" style={{ justifySelf: 'start', alignSelf: 'flex-start' }}
                            onClick={() => { set({ lines: [...s.lines, { text: '', style: 'NORMAL' }] }); setLinks(prev => [...prev, '']); }}>
                            <Plus size={14} aria-hidden="true" /> Añadir texto
                        </button>
                    )}
                </div>
                <div className="field span-2">
                    <label htmlFor="section-note">Frase final (opcional)</label>
                    <input className="input" id="section-note" value={s.note ?? ''} maxLength={500} onChange={e => set({ note: e.target.value })} />
                </div>
                <div className="field span-2">
                    <span className="label">Fotos (opcional)</span>
                    {s.images.length > 0 && (
                        <ul className="photo-grid">
                            {s.images.map((img, i) => (
                                <li key={img.name}>
                                    <img src={ImageRespository.url(img.name, 320)} alt={img.caption || `Foto ${i + 1}`} />
                                    <div className="photo-actions">
                                        <button type="button" className="btn-icon" disabled={i === 0} onClick={() => moveImage(i, -1)} aria-label={`Adelantar la foto ${i + 1}`}><ArrowLeft size={15} /></button>
                                        <button type="button" className="btn-icon" disabled={i === s.images.length - 1} onClick={() => moveImage(i, 1)} aria-label={`Atrasar la foto ${i + 1}`}><ArrowRight size={15} /></button>
                                        <button type="button" className="btn-icon" onClick={() => set({ images: s.images.filter((_, k) => k !== i) })} aria-label={`Quitar la foto ${i + 1}`}><Trash2 size={15} /></button>
                                    </div>
                                    <input className="input" value={img.caption ?? ''} maxLength={160} placeholder="Pie de foto" aria-label={`Pie de la foto ${i + 1}`}
                                        onChange={e => setImage(i, { caption: e.target.value })} />
                                    <input className="input" value={img.link ?? ''} maxLength={480} placeholder="Enlace al pulsarla" aria-label={`Enlace de la foto ${i + 1}`}
                                        onChange={e => setImage(i, { link: e.target.value })} />
                                </li>
                            ))}
                        </ul>
                    )}
                    {s.images.length > 0 && <span className="field-hint">El enlace de cada foto es opcional: correo, teléfono o web. Sin enlace, pulsarla no hace nada.</span>}
                    {s.images.length < MAX_IMAGES && (
                        <label className={`btn btn-sm photo-add ${busy ? 'is-busy' : ''}`}>
                            <ImagePlus size={15} aria-hidden="true" /> {busy ? 'Subiendo…' : 'Añadir fotos'}
                            <input type="file" accept={IMAGE_TYPES} multiple disabled={busy} aria-label="Añadir fotos"
                                onChange={e => { addPhotos(e.target.files).finally(() => undefined); e.target.value = ''; }} />
                        </label>
                    )}
                </div>
                <label className="check span-2">
                    <input type="checkbox" checked={s.visible !== false} onChange={e => set({ visible: e.target.checked })} />
                    Visible en la web
                </label>
            </div>
        </FormModal>
    );
};

const HeaderModal = ({ header, onClose, onSaved }: { header: SiteHeader; onClose: () => void; onSaved: () => void }) => {
    const [h, setH] = useState(header);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (action: () => Promise<void>, fallback: string) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (e) {
            setError(errorMessage(e, fallback));
        }
        setBusy(false);
    };
    return (
        <FormModal title="Editar cabecera" submitLabel="Guardar cabecera" busy={busy} error={error} onClose={onClose}
            onSubmit={() => run(async () => { await new SiteRepository().saveHeader(h); onSaved(); }, 'No se pudo guardar la cabecera.')}>
            <div className="form-grid">
                <div className="field span-2">
                    <label htmlFor="header-subtitle">Texto de presentación</label>
                    <textarea className="textarea" id="header-subtitle" required maxLength={400} value={h.subtitle} onChange={e => setH({ ...h, subtitle: e.target.value })} />
                </div>
                <div className="field span-2">
                    <label htmlFor="header-location">Dónde estás</label>
                    <input className="input" id="header-location" required maxLength={160} value={h.location} onChange={e => setH({ ...h, location: e.target.value })} />
                </div>
                <div className="field span-2">
                    <label htmlFor="header-sections">Título encima de las secciones</label>
                    <input className="input" id="header-sections" required maxLength={120} value={h.sectionsTitle} onChange={e => setH({ ...h, sectionsTitle: e.target.value })} />
                </div>
                <div className="field span-2">
                    <span className="label">Foto de portada (opcional)</span>
                    {h.image && <img className="news-preview" src={ImageRespository.url(h.image, 640)} alt="Foto de portada" />}
                    <div className="photo-buttons">
                        <label className={`btn btn-sm photo-add ${busy ? 'is-busy' : ''}`}>
                            <ImagePlus size={15} aria-hidden="true" /> {h.image ? 'Cambiar foto' : 'Poner foto'}
                            <input type="file" accept={IMAGE_TYPES} disabled={busy} aria-label="Foto de portada"
                                onChange={e => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) {
                                        run(async () => { const image = await upload(file); setH(prev => ({ ...prev, image })); },
                                            'No se pudo subir la foto. Tiene que ser PNG, JPG, GIF o WEBP, de 10 MB como máximo.');
                                    }
                                }} />
                        </label>
                        {h.image && (
                            <button type="button" className="btn btn-sm" onClick={() => setH({ ...h, image: null })}><Trash2 size={14} /> Quitar foto</button>
                        )}
                    </div>
                    <span className="field-hint">Sin foto se ve el dibujo de la hoja, como hasta ahora.</span>
                </div>
            </div>
        </FormModal>
    );
};

export default SiteScreen;
