import React, { useContext, useEffect, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { GripVertical, PenLine, Plus, Search, Settings2, Trash2, X } from 'lucide-react';
import { MainContext } from './MainContextProvider';
import FreeAmountModal from './FreeAmountModal';
import ModalPortal from './ModalPortal';
import ItemRepository from '../repositories/ItemRepository';
import ImageRespository from '../repositories/ImageRepository';
import Item from '../models/Item';
import { errorMessage } from '../utils/api';
import { eur } from '../utils/format';
import { tierLabel } from '../utils/pricing';

/** Productos sin código (fotocopias, chuches, agua…) a un toque, y el importe libre. */
const QuickButtons = () => {
    const { token, addItemToBasket, setOpenBasket } = useContext(MainContext);
    const [items, setItems] = useState<Item[] | null>(null);
    const [editing, setEditing] = useState(false);
    const [freeAmount, setFreeAmount] = useState(false);

    useEffect(() => {
        if (token) {
            new ItemRepository().getQuick().then(setItems).catch(() => setItems([]));
        }
    }, [token]);

    return (
        <section className="quick" aria-label="Botones rápidos">
            <div className="quick-grid">
                <button type="button" className="quick-btn is-free" onClick={() => setFreeAmount(true)}>
                    <PenLine size={20} strokeWidth={1.8} aria-hidden="true" />
                    <strong>Importe libre</strong>
                </button>
                {items?.map(item => (
                    <button key={item.id} type="button" className="quick-btn"
                        onClick={() => { addItemToBasket(item); setOpenBasket(true); }}>
                        {item.image && (
                            <img src={ImageRespository.url(item.image, 160)} alt="" loading="lazy"
                                onError={e => { e.currentTarget.style.display = 'none'; }} />
                        )}
                        <span className="quick-text">
                            <strong>{item.name}</strong>
                            <span>{eur(item.price)}</span>
                            {!!item.priceTiers?.length && <small>{tierLabel(item.priceTiers[0], eur)}</small>}
                        </span>
                    </button>
                ))}
                {items && (
                    <button type="button" className="quick-btn is-edit" onClick={() => setEditing(true)}>
                        {items.length === 0 ? <Plus size={18} aria-hidden="true" /> : <Settings2 size={18} aria-hidden="true" />}
                        <span>{items.length === 0 ? 'Añadir botones rápidos' : 'Editar botones'}</span>
                    </button>
                )}
            </div>
            {freeAmount && <FreeAmountModal onClose={() => setFreeAmount(false)} />}
            {editing && items && (
                <QuickButtonsModal
                    initial={items}
                    onClose={() => setEditing(false)}
                    onSaved={saved => { setItems(saved); setEditing(false); }}
                />
            )}
        </section>
    );
};

type ModalProps = { initial: Item[]; onClose: () => void; onSaved: (items: Item[]) => void };

const QuickButtonsModal = ({ initial, onClose, onSaved }: ModalProps) => {
    const [list, setList] = useState(initial);
    const [text, setText] = useState('');
    const [results, setResults] = useState<Item[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const q = text.trim();
        if (!q) {
            setResults([]);
            return;
        }
        let alive = true;
        const timer = setTimeout(() => {
            new ItemRepository().search(q)
                .then(found => { if (alive) setResults(found); })
                .catch(() => { if (alive) setError('No se pudo buscar.'); });
        }, 250);
        return () => { alive = false; clearTimeout(timer); };
    }, [text]);

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            onSaved(await new ItemRepository().setQuick(list.map(i => i.id)));
        } catch (e) {
            setError(errorMessage(e, 'No se pudieron guardar los botones.'));
            setBusy(false);
        }
    };

    const move = (item: Item, delta: number) => setList(prev => {
        const from = prev.indexOf(item);
        const to = from + delta;
        if (to < 0 || to >= prev.length) return prev;
        const next = [...prev];
        next.splice(to, 0, next.splice(from, 1)[0]);
        return next;
    });

    return (
        <ModalPortal>
            <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Botones rápidos">
                <div className="modal-card">
                    <button className="btn-icon modal-close" type="button" onClick={onClose} aria-label="Cerrar">
                        <X size={18} strokeWidth={2} />
                    </button>
                    <h2>Botones rápidos</h2>
                    <div className="search">
                        <Search size={18} />
                        <input className="input" type="text" value={text} onChange={e => setText(e.target.value)} autoFocus
                            placeholder="Busca un producto para añadirlo…" aria-label="Buscar producto para añadir" />
                    </div>
                    {text.trim() && (
                        <ul className="pick-list">
                            {results.filter(r => !list.some(i => i.id === r.id)).map(r => (
                                <li key={r.id}>
                                    <button type="button" onClick={() => { setList(prev => [...prev, r]); setText(''); }}>
                                        <span>{r.name}</span>
                                        <span>{eur(r.price)}</span>
                                    </button>
                                </li>
                            ))}
                            {results.length === 0 && <li className="field-hint">Sin resultados</li>}
                        </ul>
                    )}
                    {list.length === 0 ? (
                        <p className="page-sub">Todavía no hay ninguno. Los productos sin código de barras se crean en Productos › Añadir producto.</p>
                    ) : (
                        <Reorder.Group axis="y" values={list} onReorder={setList} as="div" className="quick-edit">
                            {list.map(item => (
                                <QuickRow key={item.id} item={item} onMove={d => move(item, d)}
                                    onRemove={() => setList(prev => prev.filter(i => i.id !== item.id))} />
                            ))}
                        </Reorder.Group>
                    )}
                    {error && <div className="cart-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
                    <div className="modal-actions">
                        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
                        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                            {busy ? 'Guardando…' : 'Guardar botones'}
                        </button>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

const QuickRow = ({ item, onMove, onRemove }: { item: Item; onMove: (delta: number) => void; onRemove: () => void }) => {
    const controls = useDragControls();
    return (
        <Reorder.Item value={item} as="div" className="quick-row" dragListener={false} dragControls={controls}>
            <button type="button" className="news-handle" aria-label={`Mover ${item.name}. Arrastra o usa las flechas arriba y abajo.`}
                onPointerDown={e => { e.preventDefault(); controls.start(e); }}
                onKeyDown={e => {
                    if (e.key === 'ArrowUp') { e.preventDefault(); onMove(-1); }
                    if (e.key === 'ArrowDown') { e.preventDefault(); onMove(1); }
                }}>
                <GripVertical size={18} />
            </button>
            <strong>{item.name}</strong>
            <span className="muted">{eur(item.price)}</span>
            <button type="button" className="btn-icon" onClick={onRemove} aria-label={`Quitar ${item.name}`}>
                <Trash2 size={16} />
            </button>
        </Reorder.Item>
    );
};

export default QuickButtons;
