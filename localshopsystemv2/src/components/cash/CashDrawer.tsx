import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, LockOpen, Wallet } from 'lucide-react';
import { CashSession, CashStatus } from '../../models/Cash';
import CashRepository from '../../repositories/CashRepository';
import CashSummary, { differenceText } from './CashSummary';
import { CloseCashModal, MovementModal } from './CashModals';
import MoneyInput from './MoneyInput';
import { errorMessage } from '../../utils/api';
import { eur, formatDateTime } from '../../utils/format';
import { parseCents } from '../../utils/money';

/** Caja abierta ahora: abrirla con su fondo, meter o sacar dinero y cerrarla contando. */
const CashDrawer = ({ onClosed }: { onClosed: () => void }) => {
    const [status, setStatus] = useState<CashStatus | null>(null);
    const [float, setFloat] = useState('');
    const [modal, setModal] = useState<'IN' | 'OUT' | 'CLOSE' | null>(null);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const s = await new CashRepository().current();
            setStatus(s);
            if (!s.session && s.suggestedFloat != null) {
                setFloat(prev => prev || s.suggestedFloat!.toFixed(2).replace('.', ','));
            }
        } catch (e) {
            setMsg({ ok: false, text: errorMessage(e, 'No se pudo cargar la caja.') });
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const run = async (action: () => Promise<void>, fallback: string) => {
        setBusy(true);
        setMsg(null);
        try {
            await action();
        } catch (e) {
            setMsg({ ok: false, text: errorMessage(e, fallback) });
            await load(); // puede haberla abierto o cerrado otro dispositivo
        } finally {
            setBusy(false);
        }
    };

    const open = (e: React.FormEvent) => {
        e.preventDefault();
        const cents = parseCents(float);
        if (cents === null) return;
        run(async () => {
            const session = await new CashRepository().open(cents / 100);
            setStatus({ session, suggestedFloat: null });
        }, 'No se pudo abrir la caja.');
    };

    const onMoved = (session: CashSession) => {
        setModal(null);
        setMsg(null);
        setStatus({ session, suggestedFloat: null });
    };

    const onCloseDone = (session: CashSession) => {
        setModal(null);
        setFloat('');
        setMsg({ ok: true, text: `Caja cerrada. ${differenceText(session.difference ?? 0)}${session.difference === 0 ? ' al céntimo' : ' en efectivo'}.` });
        load();
        onClosed();
    };

    // Al salir de una ventana se relee: si se cortó la conexión, puede haberse guardado.
    const dismiss = () => {
        setModal(null);
        load();
    };

    const session = status?.session;
    return (
        <section className="card card-pad cash-drawer" aria-labelledby="cash-drawer-title">
            {msg && <div className={msg.ok ? 'print-msg is-ok' : 'cart-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
            {!status ? (
                !msg && <div className="skeleton" style={{ height: 120 }} aria-busy="true" />
            ) : !session ? (
                <form onSubmit={open}>
                    <h2 className="section-title" id="cash-drawer-title">La caja está cerrada</h2>
                    <p className="page-sub">Cuenta el dinero con el que empiezas y ábrela. Lo que vendas sin abrirla no entrará en el cierre.</p>
                    <div className="cash-open">
                        <MoneyInput id="opening-float" label="Fondo inicial" value={float} onChange={setFloat} required
                            hint={status.suggestedFloat != null ? `En el último cierre se dejaron ${eur(status.suggestedFloat)}` : undefined} />
                        <button type="submit" className="btn btn-primary" disabled={busy || parseCents(float) === null}>
                            <Wallet size={16} aria-hidden="true" /> Abrir caja
                        </button>
                    </div>
                </form>
            ) : (
                <>
                    <div className="cash-head">
                        <div>
                            <h2 className="section-title" id="cash-drawer-title">Caja abierta</h2>
                            <p className="page-sub">
                                Desde el {formatDateTime(session.openedAt)}{session.openedBy ? ` · ${session.openedBy}` : ''} ·{' '}
                                {session.salesCount} {session.salesCount === 1 ? 'venta' : 'ventas'}
                            </p>
                        </div>
                        <div className="cash-actions">
                            <button type="button" className="btn btn-sm" onClick={() => setModal('IN')}>
                                <ArrowDownToLine size={14} aria-hidden="true" /> Meter dinero
                            </button>
                            <button type="button" className="btn btn-sm" onClick={() => setModal('OUT')}>
                                <ArrowUpFromLine size={14} aria-hidden="true" /> Retirar dinero
                            </button>
                            <button type="button" className="btn btn-sm" disabled={busy}
                                onClick={() => run(() => new CashRepository().openDrawer(), 'No se pudo abrir el cajón. Revisa la impresora.')}>
                                <LockOpen size={14} aria-hidden="true" /> Abrir cajón
                            </button>
                            <button type="button" className="btn btn-primary btn-sm" onClick={async () => { await load(); setModal('CLOSE'); }}>
                                Cerrar caja
                            </button>
                        </div>
                    </div>
                    <CashSummary session={session} />
                </>
            )}
            {(modal === 'IN' || modal === 'OUT') && <MovementModal type={modal} onClose={dismiss} onDone={onMoved} />}
            {modal === 'CLOSE' && session && <CloseCashModal session={session} onClose={dismiss} onDone={onCloseDone} />}
        </section>
    );
};

export default CashDrawer;
