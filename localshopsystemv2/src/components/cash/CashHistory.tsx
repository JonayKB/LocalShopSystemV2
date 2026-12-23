import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Printer } from 'lucide-react';
import Page from '../../models/Page';
import { CashSession } from '../../models/Cash';
import CashRepository from '../../repositories/CashRepository';
import CashSummary, { differenceText, differenceTone } from './CashSummary';
import Pager from '../Pager';
import { errorMessage } from '../../utils/api';
import { eur, formatDateTime } from '../../utils/format';

/** Cierres anteriores. Se recarga cuando cambia version (tras cerrar la caja). */
const CashHistory = ({ version }: { version: number }) => {
    const [data, setData] = useState<Page<CashSession> | null>(null);
    const [page, setPage] = useState(0);
    const [open, setOpen] = useState<number | null>(null);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

    const load = useCallback(() => {
        new CashRepository().history(page)
            .then(setData)
            .catch(e => setMsg({ ok: false, text: errorMessage(e, 'No se pudieron cargar los cierres.') }));
    }, [page]);
    useEffect(load, [load, version]);

    const print = async (s: CashSession) => {
        setMsg(null);
        try {
            await new CashRepository().print(s.id);
            setMsg({ ok: true, text: 'Enviado a la impresora.' });
        } catch (e) {
            setMsg({ ok: false, text: errorMessage(e, 'No se pudo imprimir. Revisa que la impresora esté encendida y conectada.') });
        }
    };

    const closed = (data?.content ?? []).filter(s => s.status === 'CLOSED');
    return (
        <section className="cash-categories" aria-labelledby="cash-history-title">
            <h2 className="section-title" id="cash-history-title">Cierres anteriores</h2>
            {msg && <div className={msg.ok ? 'print-msg is-ok' : 'cart-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
            {data && closed.length === 0 && <p className="page-sub">Aquí quedará cada cierre de caja, con lo contado y el descuadre.</p>}
            {closed.map(s => (
                <div key={s.id} className={`cash-row ${open === s.id ? 'is-open' : ''}`}>
                    <button type="button" className="cash-row-head" aria-expanded={open === s.id}
                        onClick={() => setOpen(open === s.id ? null : s.id)}>
                        <ChevronRight className="chev" size={18} aria-hidden="true" />
                        <span>
                            <strong>{formatDateTime(s.closedAt)}</strong>
                            <small>Abierta {formatDateTime(s.openedAt)}{s.closedBy ? ` · ${s.closedBy}` : ''}</small>
                        </span>
                        <span className="cash-row-sales">
                            <strong>{eur(s.cashSales + s.cardSales)}</strong>
                            <small>{s.salesCount} {s.salesCount === 1 ? 'venta' : 'ventas'}</small>
                        </span>
                        <span className={`badge ${differenceTone(s.difference ?? 0)}`}>{differenceText(s.difference ?? 0)}</span>
                    </button>
                    {open === s.id && (
                        <div className="cash-row-body">
                            <CashSummary session={s} />
                            <button type="button" className="btn btn-sm" onClick={() => print(s)}>
                                <Printer size={14} aria-hidden="true" /> Imprimir cierre
                            </button>
                        </div>
                    )}
                </div>
            ))}
            <Pager page={data} onPrev={() => setPage(p => Math.max(0, p - 1))} onNext={() => setPage(p => p + 1)} />
        </section>
    );
};

export default CashHistory;
