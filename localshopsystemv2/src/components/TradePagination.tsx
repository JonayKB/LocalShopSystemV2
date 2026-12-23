import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Receipt, Search, X } from 'lucide-react';
import Page from '../models/Page';
import Trade from '../models/Trade';
import TradeComponnet from './TradeComponent';
import TradeRepository from '../repositories/TradeRepository';
import BarcodeListener from './BarcodeListener';
import CancelTradeModal from './CancelTradeModal';
import RefundModal from './RefundModal';
import Pager from './Pager';
import { errorMessage } from '../utils/api';
import { today } from '../utils/dates';
import { eur, tradeLabel } from '../utils/format';

type Props = {
    token: string | null,
}

type Filters = { q: string; from: string; to: string };

const NO_FILTERS: Filters = { q: '', from: '', to: '' };
const PAGE_SIZE = 12;

const TradePagination = (props: Props) => {
    const [pageData, setPageData] = useState<Page<Trade> | null>(null);
    const [page, setPage] = useState(0);
    const [text, setText] = useState('');
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    const [loading, setLoading] = useState(false);
    const [showCancelled, setShowCancelled] = useState(true);
    const [toCancel, setToCancel] = useState<Trade | null>(null);
    const [toRefund, setToRefund] = useState<Trade | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const lastRequest = useRef(0);

    const apply = useCallback((change: Partial<Filters>) => {
        setPage(0);
        setFilters(prev => ({ ...prev, ...change }));
    }, []);

    // Busca al dejar de escribir.
    useEffect(() => {
        if (text.trim() === filters.q) return;
        const timer = setTimeout(() => apply({ q: text.trim() }), 300);
        return () => clearTimeout(timer);
    }, [text, filters.q, apply]);

    const fetchItems = useCallback(async () => {
        const request = ++lastRequest.current;
        setLoading(true);
        setError(null);
        try {
            const data = await new TradeRepository().search(filters, page, PAGE_SIZE);
            if (request === lastRequest.current) setPageData(data); // ignora respuestas de búsquedas anteriores
        } catch (e) {
            if (request === lastRequest.current) setError(errorMessage(e, 'No se pudieron cargar las ventas.'));
        } finally {
            if (request === lastRequest.current) setLoading(false);
        }
    }, [page, filters, props.token]);

    useEffect(() => {
        fetchItems();
    }, [fetchItems]);

    const confirmCancel = async (reason: string) => {
        if (!toCancel) return;
        await new TradeRepository().cancelTrade(toCancel.id, reason, props.token);
        setToCancel(null);
        await fetchItems();
    };

    const reprint = async (trade: Trade) => {
        setMsg(null);
        try {
            await new TradeRepository().reprint(trade.id);
            setMsg({ ok: true, text: `Ticket ${tradeLabel(trade)} enviado a la impresora.` });
        } catch (e) {
            setMsg({ ok: false, text: errorMessage(e, 'No se pudo imprimir. Revisa que la impresora esté encendida y conectada.') });
        }
    };

    const onRefunded = async (refund: Trade) => {
        setToRefund(null);
        setMsg({ ok: true, text: `Devolución ${tradeLabel(refund)} guardada: ${eur(-(refund.total ?? 0))} a devolver al cliente.` });
        await fetchItems();
    };

    const clear = () => {
        setText('');
        apply(NO_FILTERS);
    };

    const filtering = filters.q !== '' || filters.from !== '' || filters.to !== '';
    const isToday = filters.from === today() && filters.to === today();
    const trades = (pageData?.content ?? []).filter(t => showCancelled || t.status !== 'CANCELLED');

    return (
        <div>
            <BarcodeListener handleBarcodeScan={code => { setText(code); apply({ q: code }); }} />
            <div className="toolbar trade-filters">
                <div className="search">
                    <Search size={18} aria-hidden="true" />
                    <input className="input" type="text" value={text} onChange={e => setText(e.target.value)} data-barcode-entry=""
                        placeholder="Nº de ticket, producto o código de barras…" aria-label="Buscar ventas" />
                </div>
                <label className="date-field">Desde
                    <input className="input" type="date" value={filters.from} max={filters.to || undefined}
                        onChange={e => apply({ from: e.target.value })} />
                </label>
                <label className="date-field">Hasta
                    <input className="input" type="date" value={filters.to} min={filters.from || undefined}
                        onChange={e => apply({ to: e.target.value })} />
                </label>
                <button type="button" className="btn btn-sm" aria-pressed={isToday}
                    onClick={() => apply({ from: today(), to: today() })}>Hoy</button>
                {filtering && (
                    <button type="button" className="btn btn-sm" onClick={clear}><X size={14} aria-hidden="true" /> Quitar filtros</button>
                )}
            </div>
            <div className="toolbar">
                <label className="check">
                    <input type="checkbox" checked={showCancelled} onChange={e => setShowCancelled(e.target.checked)} />
                    Mostrar ventas anuladas
                </label>
                {pageData && (
                    <span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: '0.88rem' }}>
                        {pageData.totalElements} {filtering ? 'encontradas' : 'en total'}
                    </span>
                )}
            </div>

            {msg && (
                <div className={msg.ok ? 'print-msg is-ok' : 'cart-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>
            )}

            {error ? (
                <div className="cart-error" role="alert">{error}</div>
            ) : loading && !pageData ? (
                <div className="skeleton" style={{ height: 320 }} aria-busy="true" />
            ) : trades.length === 0 ? (
                <div className="empty">
                    <Receipt size={34} strokeWidth={1.4} />
                    <strong>{filtering ? 'Ninguna venta coincide' : 'No hay ventas que mostrar'}</strong>
                    <span>{filtering ? 'Prueba con otras fechas u otro texto.' : 'Las ventas que cobres aparecerán aquí.'}</span>
                </div>
            ) : (
                <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                    {trades.map(trade => (
                        <TradeComponnet key={trade.id} trade={trade} onCancel={setToCancel} onRefund={setToRefund} onReprint={reprint} />
                    ))}
                </div>
            )}

            <Pager
                page={pageData}
                onPrev={() => setPage(p => Math.max(0, p - 1))}
                onNext={() => setPage(p => pageData ? Math.min(pageData.totalPages - 1, p + 1) : p)}
            />

            {toCancel && (
                <CancelTradeModal trade={toCancel} onClose={() => setToCancel(null)} onConfirm={confirmCancel} />
            )}
            {toRefund && (
                <RefundModal trade={toRefund} onClose={() => setToRefund(null)} onDone={onRefunded} />
            )}
        </div>
    );
}

export default TradePagination
