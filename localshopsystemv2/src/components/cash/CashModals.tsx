import React, { useState } from 'react';
import { Calculator, X } from 'lucide-react';
import ModalPortal from '../ModalPortal';
import MoneyInput from './MoneyInput';
import { differenceText, differenceTone } from './CashSummary';
import CashRepository from '../../repositories/CashRepository';
import { CashSession } from '../../models/Cash';
import { errorMessage } from '../../utils/api';
import { eur } from '../../utils/format';
import { countCents, DENOMINATIONS, denominationLabel, parseCents } from '../../utils/money';

type Props = { onClose: () => void; onDone: (session: CashSession) => void };

/** Marco común: título, error y botones. */
const CashModal = ({ title, submitLabel, disabled, onClose, onSubmit, children, width = 460 }: {
    title: string;
    submitLabel: string;
    disabled: boolean;
    onClose: () => void;
    onSubmit: () => Promise<void>;
    children: React.ReactNode;
    width?: number;
}) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy || disabled) return;
        setBusy(true);
        setError(null);
        try {
            await onSubmit();
        } catch (err) {
            setError(errorMessage(err, 'No hay respuesta del servidor. Antes de repetirlo, cierra esta ventana y mira si ya aparece en la caja.'));
            setBusy(false);
        }
    };
    return (
        <ModalPortal>
            <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
                <form className="modal-card" style={{ maxWidth: width }} onSubmit={submit}>
                    <button className="btn-icon modal-close" type="button" onClick={onClose} disabled={busy} aria-label="Cerrar">
                        <X size={18} strokeWidth={2} />
                    </button>
                    <h2>{title}</h2>
                    {children}
                    {error && <div className="cart-error" role="alert" style={{ marginTop: 14 }}>{error}</div>}
                    <div className="modal-actions">
                        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
                        <button type="submit" className="btn btn-primary" disabled={busy || disabled}>
                            {busy ? 'Guardando…' : submitLabel}
                        </button>
                    </div>
                </form>
            </div>
        </ModalPortal>
    );
};

export const MovementModal = ({ type, onClose, onDone }: Props & { type: 'IN' | 'OUT' }) => {
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const cents = parseCents(amount) ?? 0;
    const out = type === 'OUT';
    return (
        <CashModal
            title={out ? 'Retirar efectivo' : 'Meter efectivo'}
            submitLabel={out ? 'Retirar' : 'Meter'}
            disabled={cents <= 0 || !reason.trim()}
            onClose={onClose}
            onSubmit={async () => onDone(await new CashRepository().move(type, cents / 100, reason.trim()))}
        >
            <MoneyInput id="move-amount" label="Importe" value={amount} onChange={setAmount} autoFocus required />
            <div className="field" style={{ marginTop: 16 }}>
                <label htmlFor="move-reason">Motivo</label>
                <input className="input" id="move-reason" maxLength={255} required value={reason} onChange={e => setReason(e.target.value)}
                    placeholder={out ? 'Ej.: pago al proveedor, ingreso en el banco…' : 'Ej.: cambio del banco…'} />
                <span className="field-hint">Se abrirá el cajón. Quedará apuntado en el cierre.</span>
            </div>
        </CashModal>
    );
};

export const CloseCashModal = ({ session, onClose, onDone }: Props & { session: CashSession }) => {
    const [counted, setCounted] = useState('');
    const [card, setCard] = useState('');
    const [next, setNext] = useState('');
    const [note, setNote] = useState('');
    const [print, setPrint] = useState(true);
    const [helper, setHelper] = useState(false);
    const [units, setUnits] = useState<Record<number, number>>({});

    const countedCents = parseCents(counted);
    const cardCents = parseCents(card);
    const nextCents = parseCents(next);
    const difference = countedCents === null ? null : (countedCents - Math.round(session.expectedCash * 100)) / 100;
    const cardDifference = cardCents === null ? null : (cardCents - Math.round(session.expectedCard * 100)) / 100;
    const tooMuch = nextCents !== null && countedCents !== null && nextCents > countedCents;

    const setCount = (cents: number, n: number) => {
        const all = { ...units, [cents]: Math.max(0, n || 0) };
        setUnits(all);
        setCounted((countCents(all) / 100).toFixed(2).replace('.', ','));
    };

    return (
        <CashModal
            title="Cerrar caja"
            submitLabel="Cerrar caja"
            width={600}
            disabled={countedCents === null || (card !== '' && cardCents === null) || (next !== '' && nextCents === null) || tooMuch}
            onClose={onClose}
            onSubmit={async () => onDone(await new CashRepository().close({
                countedCash: (countedCents ?? 0) / 100,
                countedCard: cardCents === null ? undefined : cardCents / 100,
                nextFloat: nextCents === null ? undefined : nextCents / 100,
                note: note.trim() || undefined,
                print,
            }))}
        >
            <div className="form-grid">
                <div className="span-2">
                    <MoneyInput id="close-cash" label="Efectivo contado en el cajón" value={counted} autoFocus required
                        onChange={v => { setCounted(v); setUnits({}); }}
                        hint={<>Cuéntalo todo, también el fondo. Debería haber {eur(session.expectedCash)}.</>} />
                    <div className="count-tools">
                        <button type="button" className="link-btn" onClick={() => setHelper(h => !h)} aria-expanded={helper}>
                            <Calculator size={14} aria-hidden="true" /> Contar billetes y monedas
                        </button>
                        {difference !== null && (
                            <span className={`badge ${differenceTone(difference)}`} role="status">{differenceText(difference)}</span>
                        )}
                    </div>
                    {helper && (
                        <div className="count-grid">
                            {DENOMINATIONS.map(d => (
                                <label key={d}>
                                    {denominationLabel(d)}
                                    <input className="input" type="number" min={0} step={1} inputMode="numeric" value={units[d] || ''}
                                        placeholder="0" onChange={e => setCount(d, parseInt(e.target.value))} />
                                </label>
                            ))}
                        </div>
                    )}
                </div>
                <MoneyInput id="close-card" label="Total del datáfono (opcional)" value={card} onChange={setCard}
                    hint={cardDifference === null ? `Debería marcar ${eur(session.expectedCard)}` : differenceText(cardDifference)} />
                <MoneyInput id="close-next" label="Fondo para mañana (opcional)" value={next} onChange={setNext}
                    hint={tooMuch ? 'No puede ser más de lo que hay en el cajón'
                        : nextCents !== null && countedCents !== null ? `Se retiran ${eur((countedCents - nextCents) / 100)}`
                        : 'Lo que se deja en el cajón'} />
                <div className="field span-2">
                    <label htmlFor="close-note">Nota (opcional)</label>
                    <input className="input" id="close-note" maxLength={500} value={note} onChange={e => setNote(e.target.value)}
                        placeholder="Ej.: se dio mal un cambio de 5 €" />
                </div>
                <label className="check span-2">
                    <input type="checkbox" checked={print} onChange={e => setPrint(e.target.checked)} />
                    Imprimir el cierre
                </label>
            </div>
        </CashModal>
    );
};
