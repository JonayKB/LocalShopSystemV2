import React, { useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import Trade, { PaymentMethod, TradeLine } from '../models/Trade';
import TradeRepository from '../repositories/TradeRepository';
import ModalPortal from './ModalPortal';
import { errorMessage } from '../utils/api';
import { newRequestId } from '../utils/basket';
import { eur, formatDateTime, tradeLabel } from '../utils/format';

type Props = {
    trade: Trade;
    onClose: () => void;
    onDone: (refund: Trade) => void;
};

/** Unidades de la línea que aún se pueden devolver. */
export const refundable = (l: TradeLine): number => l.quantity - (l.refundedQuantity ?? 0);

/**
 * Importe a devolver por n unidades, en céntimos. Igual que el servidor (RefundService): por
 * acumulado, para que al devolverlo todo salga exactamente lo que se cobró.
 */
export const refundCents = (l: TradeLine, n: number): number => {
    const done = l.refundedQuantity ?? 0;
    const total = Math.round(l.lineTotal * 100);
    return Math.floor((2 * total * (done + n) + l.quantity) / (2 * l.quantity)) - Math.round((l.refundedTotal ?? 0) * 100);
};

const RefundModal = ({ trade, onClose, onDone }: Props) => {
    const lines = (trade.lines ?? []).filter(l => refundable(l) > 0);
    const [units, setUnits] = useState<Record<number, number>>(
        lines.length === 1 && refundable(lines[0]) === 1 ? { [lines[0].id]: 1 } : {});
    const [reason, setReason] = useState('');
    const [method, setMethod] = useState<PaymentMethod>(trade.paymentMethod === 'CARD' ? 'CARD' : 'CASH');
    const [restock, setRestock] = useState(true);
    const [print, setPrint] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // El mismo mientras la ventana siga abierta: repetir tras un corte no devuelve dos veces.
    const [requestId, setRequestId] = useState(newRequestId);
    const sending = useRef(false);

    const chosen = lines.filter(l => (units[l.id] ?? 0) > 0);
    const total = chosen.reduce((n, l) => n + refundCents(l, units[l.id]), 0) / 100;
    const setLine = (l: TradeLine, n: number) =>
        setUnits(prev => ({ ...prev, [l.id]: Math.max(0, Math.min(refundable(l), Math.trunc(n) || 0)) }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (sending.current || chosen.length === 0) return;
        sending.current = true;
        setBusy(true);
        setError(null);
        try {
            onDone(await new TradeRepository().refund(trade.id, {
                requestId,
                lines: chosen.map(l => ({ lineId: l.id, quantity: units[l.id] })),
                reason: reason.trim() || undefined,
                paymentMethod: method,
                restock,
                print,
            }));
        } catch (err: any) {
            const status = err?.response?.status;
            if (!status || status >= 500) {
                setError('No se ha podido confirmar la devolución. Pulsa Devolver otra vez: si ya se había guardado, no se duplicará.');
            } else {
                setError(errorMessage(err, 'No se pudo hacer la devolución.'));
                if (status === 409) setRequestId(newRequestId());
            }
            setBusy(false);
        } finally {
            sending.current = false;
        }
    };

    return (
        <ModalPortal>
            <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Devolver productos">
                <form className="modal-card" style={{ maxWidth: 600 }} onSubmit={submit}>
                    <button className="btn-icon modal-close" type="button" onClick={onClose} disabled={busy} aria-label="Cerrar">
                        <X size={18} strokeWidth={2} />
                    </button>
                    <h2>Devolver de {tradeLabel(trade)}</h2>
                    <p className="page-sub" style={{ marginBottom: 14 }}>
                        {formatDateTime(trade.date)} · {eur(trade.total)}. La venta se conserva y la devolución queda aparte, con su propio número.
                    </p>
                    <div className="refund-head">
                        <span>¿Qué devuelve?</span>
                        <button type="button" className="link-btn"
                            onClick={() => setUnits(Object.fromEntries(lines.map(l => [l.id, refundable(l)])))}>
                            Todo
                        </button>
                    </div>
                    <ul className="refund-lines">
                        {lines.map(l => {
                            const n = units[l.id] ?? 0;
                            return (
                                <li key={l.id} className={n > 0 ? 'is-on' : ''}>
                                    <div>
                                        <strong>{l.description}</strong>
                                        <small>
                                            {refundable(l)} por devolver · {eur(l.lineTotal / l.quantity)} / ud.
                                        </small>
                                    </div>
                                    <div className="qty">
                                        <button type="button" onClick={() => setLine(l, n - 1)} aria-label={`Devolver uno menos de ${l.description}`}><Minus size={14} /></button>
                                        <input type="number" min={0} max={refundable(l)} value={n}
                                            aria-label={`Unidades a devolver de ${l.description}`}
                                            onFocus={e => e.currentTarget.select()}
                                            onChange={e => setLine(l, parseInt(e.target.value))} />
                                        <button type="button" onClick={() => setLine(l, n + 1)} aria-label={`Devolver uno más de ${l.description}`}><Plus size={14} /></button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="field" style={{ marginTop: 16 }}>
                        <label htmlFor="refund-reason">Motivo (opcional)</label>
                        <input id="refund-reason" className="input" value={reason} maxLength={255}
                            placeholder="Ej.: defectuoso, talla equivocada…" onChange={e => setReason(e.target.value)} />
                    </div>
                    <div className="seg" role="radiogroup" aria-label="Cómo se devuelve el dinero" style={{ marginTop: 16 }}>
                        {([['CASH', 'Efectivo'], ['CARD', 'Tarjeta']] as const).map(([value, label]) => (
                            <button key={value} type="button" role="radio" aria-checked={method === value}
                                className={method === value ? 'is-active' : ''} onClick={() => setMethod(value)}>
                                {label}
                            </button>
                        ))}
                    </div>
                    <div className="refund-checks">
                        <label className="check">
                            <input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />
                            Vuelve al stock (desmárcalo si está roto o abierto: se apunta como merma)
                        </label>
                        <label className="check">
                            <input type="checkbox" checked={print} onChange={e => setPrint(e.target.checked)} />
                            Imprimir ticket de devolución
                        </label>
                    </div>
                    {error && <div className="cart-error" role="alert" style={{ marginTop: 14 }}>{error}</div>}
                    <div className="modal-actions">
                        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
                        <button type="submit" className="btn btn-primary" disabled={busy || chosen.length === 0}>
                            {busy ? 'Devolviendo…' : `Devolver ${eur(total)}`}
                        </button>
                    </div>
                </form>
            </div>
        </ModalPortal>
    );
};

export default RefundModal;
