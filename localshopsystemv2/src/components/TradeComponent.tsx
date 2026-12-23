import React, { useState } from 'react'
import { Ban, ChevronRight, Info, Printer, Undo2 } from 'lucide-react'
import Trade from '../models/Trade'
import { refundable } from './RefundModal'
import { eur, formatDateTime, isCancelled, tradeLabel, tradeTotal, verifactuInfo } from '../utils/format'

type Props = {
    trade: Trade,
    onCancel?: (trade: Trade) => void;
    onRefund?: (trade: Trade) => void;
    onReprint?: (trade: Trade) => void;
}

type Row = { key: string; name: string; qty: number; unit: number; rate: number | null; total: number; discount?: number; refunded?: number };

/** Líneas a mostrar: las congeladas de la venta o, en ventas antiguas, las agrupadas por producto. */
const rowsOf = (trade: Trade): Row[] => {
    if (trade.lines && trade.lines.length > 0) {
        return trade.lines.map((l, i) => ({
            key: `${l.itemId ?? 'x'}-${i}`,
            name: l.description,
            qty: l.quantity,
            unit: l.unitPrice,
            rate: l.taxRate,
            total: l.lineTotal,
            discount: l.discount,
            refunded: l.refundedQuantity,
        }));
    }
    const grouped: Record<string, Row> = {};
    trade.items.forEach(item => {
        const k = String(item.id);
        if (grouped[k]) {
            grouped[k].qty += 1;
            grouped[k].total += item.price;
        } else {
            grouped[k] = { key: k, name: item.name, qty: 1, unit: item.price, rate: null, total: item.price };
        }
    });
    return Object.values(grouped);
};

const TradeComponnet = (props: Props) => {
    const { trade } = props;
    const [open, setOpen] = useState(false);
    const cancelled = isCancelled(trade);
    const rows = rowsOf(trade);
    const aeat = verifactuInfo(trade.verifactuStatus);
    const isRefund = trade.refundOfId != null;
    const refunded = trade.refundedTotal ?? 0;
    const canRefund = !cancelled && !isRefund && (trade.lines ?? []).some(l => refundable(l) > 0);
    // Con devoluciones hechas, el servidor no deja anular la venta: hay que anular antes la devolución.
    const canCancel = !cancelled && refunded === 0;

    return (
        <div className={`trade ${open ? 'is-open' : ''} ${cancelled ? 'is-cancelled' : ''}`}>
            <button className="trade-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
                <ChevronRight className="chev" size={18} />
                <span className="trade-no">{tradeLabel(trade)}</span>
                <span className="trade-date">{formatDateTime(trade.date)}</span>
                <span className="trade-status">
                    {cancelled ? <span className="badge badge-danger">Anulada</span>
                        : isRefund ? <span className="badge badge-warn">Devolución</span>
                        : <span className="badge badge-ok">Emitida</span>}
                    {refunded > 0 && !cancelled && <span className="badge badge-warn">{canRefund ? 'Devuelta en parte' : 'Devuelta'}</span>}
                    <span className="badge badge-muted">{trade.paymentMethod === 'CARD' ? 'Tarjeta' : 'Efectivo'}</span>
                    {aeat && <span className={`badge badge-${aeat.tone}`} title={aeat.hint}>{aeat.label}</span>}
                </span>
                <span className="trade-total">{eur(tradeTotal(trade))}</span>
                <span className="trade-act">
                    {canCancel && (
                        <span
                            role="button"
                            tabIndex={0}
                            className="btn btn-danger btn-sm"
                            aria-label={`Anular venta ${tradeLabel(trade)}`}
                            onClick={(e) => { e.stopPropagation(); props.onCancel?.(trade); }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    props.onCancel?.(trade);
                                }
                            }}
                        >
                            <Ban size={14} /> Anular
                        </span>
                    )}
                </span>
            </button>

            <div className="trade-body">
                <div>
                    <div className="trade-detail">
                        {cancelled && (
                            <div className="trade-note">
                                <Info size={16} />
                                <span>
                                    Anulada{trade.cancelledAt ? ` el ${formatDateTime(trade.cancelledAt)}` : ''}
                                    {trade.cancellationReason ? ` — ${trade.cancellationReason}` : ''}. {isRefund ? 'Se deshizo el cambio de stock' : 'El stock se devolvió'} y no cuenta en caja ni en informes.
                                </span>
                            </div>
                        )}
                        {isRefund && (
                            <p className="trade-info">
                                Devolución de la venta <strong>{trade.refundOfNumber ?? `#${trade.refundOfId}`}</strong>
                                {trade.refundReason ? ` — ${trade.refundReason}` : ''}
                            </p>
                        )}
                        <div className="table-wrap">
                            <table className="table">
                                <thead>
                                    <tr>
                                        <th>Producto</th>
                                        <th className="num">Cant.</th>
                                        <th className="num">Precio</th>
                                        <th className="num">IGIC</th>
                                        <th className="num">Importe</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map(r => (
                                        <tr key={r.key}>
                                            <td className="name">
                                                {r.name}
                                                {!!r.discount && !isRefund && <small className="sub">Descuento −{eur(r.discount)}</small>}
                                                {!!r.refunded && <small className="sub">{r.refunded} {r.refunded === 1 ? 'devuelta' : 'devueltas'}</small>}
                                            </td>
                                            <td className="num">{r.qty}</td>
                                            <td className="num">{eur(r.unit)}</td>
                                            <td className="num">{r.rate != null ? `${r.rate}%` : '—'}</td>
                                            <td className="num">{eur(r.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {trade.total != null && (
                            <div className="trade-sums">
                                <span>Base <strong>{eur(trade.totalBase)}</strong></span>
                                <span>IGIC <strong>{eur(trade.totalTax)}</strong></span>
                                {!isRefund && !!trade.discountTotal && <span>Descuentos <strong>−{eur(trade.discountTotal)}</strong></span>}
                                <span>Total <strong>{eur(trade.total)}</strong></span>
                                {refunded > 0 && <span>Devuelto <strong>−{eur(refunded)}</strong></span>}
                            </div>
                        )}
                        <div className="trade-actions">
                            <button type="button" className="btn btn-sm" onClick={() => props.onReprint?.(trade)}>
                                <Printer size={14} /> Reimprimir ticket
                            </button>
                            {canRefund && (
                                <button type="button" className="btn btn-sm" onClick={() => props.onRefund?.(trade)}>
                                    <Undo2 size={14} /> Devolver productos
                                </button>
                            )}
                            {canCancel && (
                                <button type="button" className="btn btn-danger btn-sm trade-cancel" onClick={() => props.onCancel?.(trade)}>
                                    <Ban size={14} /> {isRefund ? 'Anular devolución' : 'Anular venta'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default TradeComponnet
