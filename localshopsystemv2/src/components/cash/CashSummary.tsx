import React from 'react';
import { CashSession } from '../../models/Cash';
import { eur, formatDateTime } from '../../utils/format';

/** Diferencia con palabras: "Falta" o "Sobra" se entiende mejor que un signo. */
export const differenceText = (n: number): string => (n === 0 ? 'Cuadra' : n < 0 ? `Faltan ${eur(-n)}` : `Sobran ${eur(n)}`);
export const differenceTone = (n: number): string => (n === 0 ? 'badge-ok' : n < 0 ? 'badge-danger' : 'badge-warn');

const Row = ({ label, amount, sign = 1, strong }: { label: string; amount: number; sign?: 1 | -1; strong?: boolean }) => (
    <div className={strong ? 'is-strong' : ''}>
        <dt>{label}</dt>
        <dd>{sign < 0 && amount !== 0 ? '−' : ''}{eur(amount)}</dd>
    </div>
);

/** De dónde sale el efectivo que debería haber, partida a partida, y los movimientos. */
const CashSummary = ({ session: s }: { session: CashSession }) => (
    <div className="cash-summary">
        <dl className="cash-sheet" aria-label="Efectivo">
            <Row label="Fondo inicial" amount={s.openingFloat} />
            <Row label="Ventas en efectivo" amount={s.cashSales} />
            {s.movementsIn > 0 && <Row label="Entradas" amount={s.movementsIn} />}
            {s.cashRefunds > 0 && <Row label="Devoluciones" amount={s.cashRefunds} sign={-1} />}
            {s.cashCancelled > 0 && <Row label="Anulaciones" amount={s.cashCancelled} sign={-1} />}
            {s.movementsOut > 0 && <Row label="Retiradas" amount={s.movementsOut} sign={-1} />}
            <Row label="Debería haber en efectivo" amount={s.expectedCash} strong />
            {s.countedCash != null && <Row label="Contado" amount={s.countedCash} />}
        </dl>
        <dl className="cash-sheet" aria-label="Tarjeta">
            <Row label="Ventas con tarjeta" amount={s.cardSales} />
            {s.cardRefunds > 0 && <Row label="Devoluciones" amount={s.cardRefunds} sign={-1} />}
            {s.cardCancelled > 0 && <Row label="Anulaciones" amount={s.cardCancelled} sign={-1} />}
            <Row label="Debería marcar el datáfono" amount={s.expectedCard} strong />
            {s.countedCard != null && <Row label="Total del datáfono" amount={s.countedCard} />}
        </dl>
        {s.movements.length > 0 && (
            <div className="cash-moves">
                <h3>Entradas y retiradas</h3>
                <ul>
                    {s.movements.map(m => (
                        <li key={m.id}>
                            <span>{m.reason}<small>{formatDateTime(m.createdAt)}{m.createdBy ? ` · ${m.createdBy}` : ''}</small></span>
                            <strong className={m.type === 'OUT' ? 'neg' : 'pos'}>{m.type === 'OUT' ? '−' : '+'}{eur(m.amount)}</strong>
                        </li>
                    ))}
                </ul>
            </div>
        )}
        {s.note && <p className="cash-note">{s.note}</p>}
    </div>
);

export default CashSummary;
