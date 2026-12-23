import React, { useContext, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MainContext } from './MainContextProvider';
import BarcodeListener, { ignoreScan } from './BarcodeListener';
import ModalPortal from './ModalPortal';
import { addFree } from '../utils/basket';

type Props = { onClose: () => void };

/** Cobrar algo que no tiene ficha: importe, nombre y categoría (que decide el IGIC). */
const FreeAmountModal = ({ onClose }: Props) => {
    const { categories, setSale, setOpenBasket } = useContext(MainContext);
    const form = useRef<HTMLFormElement>(null);
    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const price = Math.round(parseFloat(amount) * 100) / 100;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!(price > 0)) return;
        setSale(prev => addFree(prev, {
            description: description.trim() || 'Varios',
            unitPrice: price,
            categoryId: categoryId ? Number(categoryId) : null,
        }));
        onClose();
        setOpenBasket(true);
    };

    return (
        <ModalPortal>
            <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Importe libre">
                <form ref={form} className="modal-card" style={{ maxWidth: 440 }} onSubmit={submit}>
                    <BarcodeListener handleBarcodeScan={ignoreScan} within={form} />
                    <button className="btn-icon modal-close" type="button" onClick={onClose} aria-label="Cerrar">
                        <X size={18} strokeWidth={2} />
                    </button>
                    <h2>Importe libre</h2>
                    <div className="form-grid">
                        <div className="field span-2">
                            <label htmlFor="free-amount">Importe (€)</label>
                            <input className="input input-big" id="free-amount" type="number" min="0.01" step="0.01" required
                                autoFocus value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" />
                            <span className="field-hint">IGIC incluido</span>
                        </div>
                        <div className="field span-2">
                            <label htmlFor="free-description">Qué es (sale en el ticket)</label>
                            <input className="input" id="free-description" maxLength={255} value={description}
                                onChange={e => setDescription(e.target.value)} placeholder="Varios" />
                        </div>
                        <div className="field span-2">
                            <label htmlFor="free-category">Categoría</label>
                            <select className="select" id="free-category" value={categoryId}
                                onChange={e => setCategoryId(e.target.value)}>
                                <option value="">Sin categoría</option>
                                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <span className="field-hint">Decide el IGIC que se aplica y dónde cuenta en los informes. No mueve stock.</span>
                        </div>
                    </div>
                    <div className="modal-actions">
                        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
                        <button type="submit" className="btn btn-primary" disabled={!(price > 0)}>Añadir a la venta</button>
                    </div>
                </form>
            </div>
        </ModalPortal>
    );
};

export default FreeAmountModal;
