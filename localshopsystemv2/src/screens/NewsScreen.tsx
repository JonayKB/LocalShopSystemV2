import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { Eye, EyeOff, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react';
import Cropper, { Area } from 'react-easy-crop';
import PageHeader from '../components/PageHeader';
import ModalPortal from '../components/ModalPortal';
import NewsRepository from '../repositories/NewsRepository';
import ImageRespository from '../repositories/ImageRepository';
import News from '../models/News';
import getCroppedImg from '../utils/CropImage';
import { errorMessage } from '../utils/api';
import { showConfirm } from '../utils/dialogs';
import { PLACEHOLDER_IMG } from '../utils/placeholder';

const MAX_TITLE = 160;
const MAX_BODY = 5000;
/** Proporción de la foto en la web pública (tarjeta apaisada). */
const IMAGE_ASPECT = 16 / 10;

const fmtDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
export const newsDate = (iso?: string) => (iso ? fmtDate.format(new Date(iso)).replace('.', '') : '');

const EMPTY: News = { title: '', body: '', image: null, published: true };

/** Gestión de las noticias que aparecen en la web pública. */
const NewsScreen = () => {
    const [list, setList] = useState<News[] | null>(null);
    const [editing, setEditing] = useState<News | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [savingOrder, setSavingOrder] = useState(false);
    const repo = new NewsRepository();
    /** Orden guardado en el servidor y lista en pantalla (para guardar al soltar). */
    const savedOrder = useRef<string>('');
    const listRef = useRef<News[] | null>(null);
    listRef.current = list;

    const load = useCallback(async () => {
        try {
            const all = await new NewsRepository().getAll();
            savedOrder.current = all.map(n => n.id).join(',');
            setList(all);
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'No se pudieron cargar las noticias.'));
            setList([]);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    /** Al soltar (o mover con el teclado): guarda el orden si ha cambiado. */
    const persistOrder = async (current: News[] | null = listRef.current) => {
        if (!current) return;
        const ids = current.map(n => n.id as number);
        if (ids.join(',') === savedOrder.current) return;
        setSavingOrder(true);
        try {
            const saved = await new NewsRepository().reorder(ids);
            savedOrder.current = saved.map(n => n.id).join(',');
            setError(null);
        } catch (e) {
            setError(errorMessage(e, 'No se pudo guardar el orden.'));
            await load();
        } finally {
            setSavingOrder(false);
        }
    };

    const moveBy = (n: News, delta: number) => {
        if (!list) return;
        const from = list.indexOf(n);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= list.length) return;
        const next = [...list];
        next.splice(to, 0, next.splice(from, 1)[0]);
        setList(next);
        persistOrder(next);
    };

    const togglePublished = async (n: News) => {
        try {
            await repo.save({ ...n, published: !n.published });
            await load();
        } catch (e) {
            setError(errorMessage(e, 'No se pudo cambiar la visibilidad.'));
        }
    };

    const remove = async (n: News) => {
        if (!n.id) return;
        const accepted = await showConfirm(`¿Borrar «${n.title}»?`, {
            message: 'La noticia desaparecerá de la web. No se puede deshacer.',
            confirmLabel: 'Borrar noticia',
        });
        if (!accepted) return;
        try {
            await repo.delete(n.id);
            await load();
        } catch (e) {
            setError(errorMessage(e, 'No se pudo borrar la noticia.'));
        }
    };

    return (
        <>
            <PageHeader
                eyebrow="Web pública"
                title="Noticias"
                sub="Lo que publiques aquí aparece en la página principal en este mismo orden; la primera sale destacada. Arrastra desde el asa para cambiar el orden. Las ocultas solo se ven en el panel."
                actions={
                    <button className="btn btn-primary" onClick={() => setEditing({ ...EMPTY })}>
                        <Plus size={17} /> Nueva noticia
                    </button>
                }
            />
            {error && <div className="cart-error" role="alert">{error}</div>}
            <section className="card card-pad">
                {list === null && <div className="skeleton" style={{ height: 120 }} aria-busy="true" />}
                {list?.length === 0 && !error && (
                    <p className="page-sub" style={{ margin: 0 }}>Todavía no hay noticias. Crea la primera con «Nueva noticia».</p>
                )}
                {list && list.length > 0 && (
                    <Reorder.Group axis="y" values={list} onReorder={setList} className="news-list" as="div">
                        {list.map((n, i) => (
                            <NewsRow
                                key={n.id}
                                news={n}
                                first={i === 0}
                                onDrop={() => persistOrder()}
                                onMove={(d) => moveBy(n, d)}
                                onToggle={() => togglePublished(n)}
                                onEdit={() => setEditing(n)}
                                onDelete={() => remove(n)}
                            />
                        ))}
                    </Reorder.Group>
                )}
                {savingOrder && <span className="field-hint" aria-live="polite">Guardando orden…</span>}
            </section>
            {editing && (
                <NewsModal
                    draft={editing}
                    onClose={() => setEditing(null)}
                    onSaved={async () => {
                        setEditing(null);
                        await load();
                    }}
                />
            )}
        </>
    );
};

type RowProps = {
    news: News;
    first: boolean;
    onDrop: () => void;
    onMove: (delta: number) => void;
    onToggle: () => void;
    onEdit: () => void;
    onDelete: () => void;
};

/** Fila arrastrable: solo el asa inicia el arrastre (los botones siguen funcionando). */
const NewsRow = ({ news: n, first, onDrop, onMove, onToggle, onEdit, onDelete }: RowProps) => {
    const controls = useDragControls();
    return (
        <Reorder.Item
            value={n}
            as="div"
            dragListener={false}
            dragControls={controls}
            onDragEnd={onDrop}
            className={`news-row ${n.published ? '' : 'is-hidden'}`}
            whileDrag={{ scale: 1.01, boxShadow: '0 12px 32px rgba(0,0,0,0.12)', zIndex: 2 }}
        >
            <button
                type="button"
                className="news-handle"
                onPointerDown={(e) => { e.preventDefault(); controls.start(e); }}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') { e.preventDefault(); onMove(-1); }
                    if (e.key === 'ArrowDown') { e.preventDefault(); onMove(1); }
                }}
                aria-label={`Mover ${n.title}. Arrastra o usa las flechas arriba y abajo.`}
                title="Arrastra para cambiar el orden"
            >
                <GripVertical size={18} />
            </button>
            <img src={ImageRespository.url(n.image, 320)} alt="" loading="lazy" draggable={false}
                onError={(e) => { if (e.currentTarget.src !== PLACEHOLDER_IMG) e.currentTarget.src = PLACEHOLDER_IMG; }} />
            <div className="news-row-text">
                <strong>{n.title}</strong>
                <span className="news-row-meta">
                    {newsDate(n.createdAt)}
                    {first && n.published && <span className="news-badge is-featured">Destacada</span>}
                    {!n.published && <span className="news-badge">Oculta</span>}
                </span>
                <p>{n.body}</p>
            </div>
            <div className="news-row-actions">
                <button className="btn btn-sm" onClick={onToggle}
                    aria-label={n.published ? `Ocultar ${n.title}` : `Publicar ${n.title}`}>
                    {n.published ? <><EyeOff size={14} /> Ocultar</> : <><Eye size={14} /> Publicar</>}
                </button>
                <button className="btn btn-sm" onClick={onEdit} aria-label={`Editar ${n.title}`}>
                    <Pencil size={14} /> Editar
                </button>
                <button className="btn btn-sm btn-danger" onClick={onDelete} aria-label={`Borrar ${n.title}`}>
                    <Trash2 size={14} />
                </button>
            </div>
        </Reorder.Item>
    );
};

type ModalProps = { draft: News; onClose: () => void; onSaved: () => void };

const NewsModal = ({ draft, onClose, onSaved }: ModalProps) => {
    const [title, setTitle] = useState(draft.title);
    const [body, setBody] = useState(draft.body);
    const [published, setPublished] = useState(draft.published);
    const [image, setImage] = useState<string | null>(draft.image ?? null);
    const [previewUrl, setPreviewUrl] = useState<string | undefined>(
        draft.image ? ImageRespository.url(draft.image, 640) : undefined
    );
    const [croppingSrc, setCroppingSrc] = useState<string | null>(null);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area>();
    const [croppedImage, setCroppedImage] = useState<File | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const isNew = draft.id === undefined;

    const applyCrop = async () => {
        if (!croppingSrc || !croppedAreaPixels) return;
        const blob = await getCroppedImg(croppingSrc, croppedAreaPixels);
        setCroppingSrc(null);
        setPreviewUrl(URL.createObjectURL(blob));
        setCroppedImage(new File([blob], `noticia_${draft.id ?? 'nueva'}_${Date.now()}.png`, { type: 'image/png' }));
    };

    const removeImage = () => {
        setImage(null);
        setCroppedImage(null);
        setPreviewUrl(undefined);
    };

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !body.trim()) {
            setError('El título y el texto son obligatorios.');
            return;
        }
        if (croppingSrc) {
            setError('Aplica el recorte de la imagen antes de guardar.');
            return;
        }
        setError(null);
        setSaving(true);
        try {
            let finalImage = image;
            if (croppedImage) {
                finalImage = await new ImageRespository().uploadImage(croppedImage);
            }
            await new NewsRepository().save({
                id: draft.id,
                title: title.trim(),
                body: body.trim(),
                image: finalImage,
                published,
            });
            onSaved();
        } catch (err) {
            setError(errorMessage(err, 'No se pudo guardar la noticia. Inténtalo de nuevo.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalPortal>
            <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={isNew ? 'Nueva noticia' : 'Editar noticia'}>
                <div className="modal-card" style={{ maxWidth: 620 }}>
                    <button className="btn-icon modal-close" onClick={onClose} aria-label="Cerrar" type="button">
                        <X size={18} strokeWidth={2} />
                    </button>
                    <h2>{isNew ? 'Nueva noticia' : 'Editar noticia'}</h2>
                    <form onSubmit={onSubmit}>
                        <div className="form-grid">
                            <div className="field span-2">
                                <label htmlFor="news-title">Título</label>
                                <input className="input" id="news-title" value={title} required autoFocus maxLength={MAX_TITLE}
                                    onChange={e => setTitle(e.target.value)} placeholder="Ej.: ¡Llegan los helados de verano!" />
                            </div>
                            <div className="field span-2">
                                <label htmlFor="news-body">Texto</label>
                                <textarea className="textarea" id="news-body" value={body} required maxLength={MAX_BODY}
                                    rows={6} onChange={e => setBody(e.target.value)}
                                    placeholder="Cuenta la novedad. Los saltos de línea se respetan." />
                                <span className="field-hint">{body.length} / {MAX_BODY}</span>
                            </div>
                            <div className="field span-2">
                                <label className="news-check">
                                    <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} />
                                    Publicada (visible en la web)
                                </label>
                            </div>
                            <div className="field span-2">
                                <label htmlFor="news-image">Imagen (opcional)</label>
                                <input
                                    className="input"
                                    type="file"
                                    accept="image/*"
                                    id="news-image"
                                    onChange={e => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            setCroppingSrc(URL.createObjectURL(file));
                                            setCrop({ x: 0, y: 0 });
                                            setZoom(1);
                                        }
                                    }}
                                />
                                {croppingSrc ? (
                                    <div>
                                        <div className="crop-box" style={{ marginTop: 12 }}>
                                            <Cropper
                                                image={croppingSrc}
                                                crop={crop}
                                                zoom={zoom}
                                                aspect={IMAGE_ASPECT}
                                                onCropChange={setCrop}
                                                onZoomChange={setZoom}
                                                onCropComplete={(_, pixels) => setCroppedAreaPixels(pixels)}
                                            />
                                        </div>
                                        <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={applyCrop}>
                                            Aplicar recorte
                                        </button>
                                    </div>
                                ) : (
                                    previewUrl && (
                                        <div style={{ marginTop: 12 }}>
                                            <img className="news-preview" src={previewUrl} alt="Vista previa" />
                                            <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={removeImage}>
                                                <Trash2 size={14} /> Quitar imagen
                                            </button>
                                        </div>
                                    )
                                )}
                            </div>
                        </div>
                        {error && <div className="cart-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
                        <div className="modal-actions">
                            <button type="button" className="btn" onClick={onClose}>Cancelar</button>
                            <button type="submit" className="btn btn-primary" disabled={saving}>
                                {saving ? 'Guardando…' : 'Guardar noticia'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
};

export default NewsScreen;
