import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Banknote, CircleCheck, CreditCard, Minus, PenLine, Percent, Plus, ShoppingBag, X } from 'lucide-react';
import { MainContext } from './MainContextProvider';
import BarcodeListener, { ignoreScan } from './BarcodeListener';
import DiscountEditor from './DiscountEditor';
import FreeAmountModal from './FreeAmountModal';
import TradeRepository from '../repositories/TradeRepository';
import ItemRepository from '../repositories/ItemRepository';
import Item from '../models/Item';
import { eur, tradeLabel } from '../utils/format';
import { PaymentMethod } from '../models/Trade';
import { BasketLine, emptySale, lineInput, lineName, newRequestId, refreshItems, setLineDiscount, setQuantity } from '../utils/basket';
import { saleTotals } from '../utils/pricing';
import { errorMessage } from '../utils/api';

const euros = (cents: number) => eur(cents / 100);

/** Cantidad editable: se puede dejar en blanco mientras se escribe la nueva. */
const QuantityInput = ({ line, onChange }: { line: BasketLine; onChange: (n: number) => void }) => {
    const [blank, setBlank] = useState(false);
    return (
        <input
            type="number"
            min={1}
            value={blank ? '' : line.quantity}
            aria-label={`Cantidad de ${lineName(line)}`}
            onFocus={e => e.currentTarget.select()}
            onBlur={() => setBlank(false)}
            onChange={e => {
                const n = parseInt(e.target.value);
                setBlank(!(n >= 1));
                if (n >= 1) onChange(n);
            }}
        />
    );
};

const Basket: React.FC = () => {
    const { sale, setSale, openBasket, setOpenBasket, token } = useContext(MainContext);
    const [printTicket, setPrintTicket] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
    const [error, setError] = useState<string | null>(null);
    /** La venta anterior se guardó pero la cesta ha cambiado: hay que decidir qué hacer con ella. */
    const [conflict, setConflict] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    /** Qué descuento se está editando: la clave de una línea o 'sale'. */
    const [editing, setEditing] = useState<string | null>(null);
    const [freeAmount, setFreeAmount] = useState(false);
    const cart = useRef<HTMLElement>(null);
    const charging = useRef(false);

    const { lines } = sale;
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const totals = saleTotals(lines.map(lineInput), sale.discount);

    /** Vuelve a leer los productos de la cesta: sus precios pueden haber cambiado. */
    const refresh = useCallback(async (current: BasketLine[]) => {
        const ids = current.flatMap(l => (l.item ? [l.item.id] : []));
        const repo = new ItemRepository();
        const fresh = new Map<number, Item | null>();
        await Promise.all(ids.map(id => repo.getItemById(String(id))
            .then(item => { fresh.set(id, item || null); })
            .catch(() => undefined))); // sin conexión se queda como estaba
        setSale(prev => refreshItems(prev, fresh));
    }, [setSale]);

    // Venta recuperada al arrancar: puede ser de hace horas.
    const restored = useRef(lines);
    useEffect(() => {
        if (token && restored.current.length > 0) {
            refresh(restored.current);
            restored.current = [];
        }
    }, [token, refresh]);

    useEffect(() => {
        if (lines.length > 0) setNotice(null);
    }, [lines.length]);

    const playSound = (src: string) => {
        try {
            new Audio(src).play().catch(() => undefined);
        } catch {
            /* sin audio */
        }
    };

    const startOver = () => {
        setSale(emptySale());
        setPrintTicket(false);
        setPaymentMethod('CASH');
        setError(null);
        setConflict(false);
        setEditing(null);
    };

    const charge = async () => {
        if (charging.current || lines.length === 0) return; // doble clic
        charging.current = true;
        setError(null);
        setConflict(false);
        setBusy(true);
        try {
            const trade = await new TradeRepository().createTrade(sale, {
                print: printTicket,
                paymentMethod,
                expectedTotal: totals.total / 100,
            });
            playSound('/success_sound.mp3');
            startOver();
            if (trade.replayed) {
                setNotice(`La venta ${tradeLabel(trade)} ya estaba guardada: no se ha cobrado dos veces. Si no salió el ticket, imprímelo desde Ventas.`);
            } else {
                setOpenBasket(false);
            }
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        } catch (e: any) {
            const status = e?.response?.status;
            if (!status || status >= 500) {
                setError('No se ha podido confirmar la venta. Pulsa Cobrar otra vez: si ya se había guardado, no se duplicará.');
            } else {
                setError(errorMessage(e, 'No se pudo registrar la venta. Inténtalo de nuevo.'));
                setConflict(status === 409);
                if (status === 412 || status === 404) await refresh(lines);
            }
        } finally {
            charging.current = false;
            setBusy(false);
        }
    };

    return (
        <>
            {/* El lector no debe escribir en la cesta, tampoco en las pantallas que no usan códigos. */}
            <BarcodeListener handleBarcodeScan={ignoreScan} within={cart} />
            <button
                className={`cart-fab ${openBasket ? 'is-hidden' : ''}`}
                onClick={() => setOpenBasket(true)}
                aria-label="Abrir carrito"
            >
                <ShoppingBag size={20} strokeWidth={1.9} />
                <span>{count > 0 ? euros(totals.total) : 'Carrito'}</span>
                {count > 0 && <span className="cart-count">{count}</span>}
            </button>

            <div className={`admin-scrim ${openBasket ? 'is-open' : ''}`} onClick={() => setOpenBasket(false)} />

            <aside ref={cart} className={`cart ${openBasket ? 'is-open' : ''}`} aria-label="Venta actual">
                <div className="cart-head">
                    <h2>Venta actual</h2>
                    <div className="cart-head-actions">
                        <button type="button" className="btn btn-sm" onClick={() => setFreeAmount(true)}>
                            <PenLine size={14} aria-hidden="true" /> Importe libre
                        </button>
                        <button className="btn-icon" onClick={() => setOpenBasket(false)} aria-label="Cerrar carrito">
                            <X size={20} strokeWidth={1.9} />
                        </button>
                    </div>
                </div>

                {lines.length === 0 ? (
                    <div className="cart-list" style={{ display: 'grid', placeItems: 'center' }}>
                        {notice ? (
                            <div className="empty" style={{ border: 'none' }} role="status">
                                <CircleCheck size={36} strokeWidth={1.4} />
                                <strong>Venta guardada</strong>
                                <span>{notice}</span>
                            </div>
                        ) : (
                            <div className="empty" style={{ border: 'none' }}>
                                <ShoppingBag size={36} strokeWidth={1.4} />
                                <strong>El carrito está vacío</strong>
                                <span>Escanea un código o elige un producto.</span>
                            </div>
                        )}
                    </div>
                ) : (
                    <ul className="cart-list">
                        {lines.map((line, i) => {
                            const p = totals.lines[i];
                            const name = lineName(line);
                            const byQuantity = p.saved - p.manual;
                            return (
                                <li key={line.key} className="cart-line">
                                    <span className="cart-name">{name}</span>
                                    <span className="cart-sum">
                                        {p.saved > 0 && <s>{euros(p.gross)}</s>} {euros(p.net)}
                                    </span>
                                    <span className="cart-unit">
                                        {euros(p.unit)} / ud.
                                        {byQuantity > 0 && <span className="cart-saving">Por cantidad −{euros(byQuantity)}</span>}
                                        {p.manual > 0 && <span className="cart-saving">Descuento −{euros(p.manual)}</span>}
                                    </span>
                                    <div className="qty">
                                        <button
                                            type="button"
                                            className={line.discount ? 'is-on' : ''}
                                            onClick={() => setEditing(editing === line.key ? null : line.key)}
                                            aria-label={`Descuento de ${name}`}
                                            aria-expanded={editing === line.key}
                                            title="Descuento"
                                        >
                                            <Percent size={14} />
                                        </button>
                                        <button type="button" onClick={() => setSale(prev => setQuantity(prev, line.key, line.quantity - 1))}
                                            aria-label={`Quitar uno de ${name}`}>
                                            <Minus size={14} />
                                        </button>
                                        <QuantityInput line={line} onChange={n => setSale(prev => setQuantity(prev, line.key, n))} />
                                        <button type="button" onClick={() => setSale(prev => setQuantity(prev, line.key, line.quantity + 1))}
                                            aria-label={`Añadir uno de ${name}`}>
                                            <Plus size={14} />
                                        </button>
                                    </div>
                                    {editing === line.key && (
                                        <DiscountEditor
                                            target={name}
                                            value={line.discount}
                                            onChange={d => setSale(prev => setLineDiscount(prev, line.key, d))}
                                            onClose={() => setEditing(null)}
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}

                <div className="cart-foot">
                    {lines.length > 0 && (
                        <div className="cart-discount">
                            {editing === 'sale' ? (
                                <DiscountEditor
                                    target="toda la venta"
                                    value={sale.discount}
                                    onChange={d => setSale(prev => ({ ...prev, discount: d }))}
                                    onClose={() => setEditing(null)}
                                />
                            ) : (
                                <button type="button" className="link-btn" onClick={() => setEditing('sale')}>
                                    {sale.discount ? 'Cambiar descuento' : 'Descuento a toda la venta'}
                                </button>
                            )}
                            {totals.discount > 0 && <span className="cart-saving">−{euros(totals.discount)}</span>}
                        </div>
                    )}
                    <div className="cart-total">
                        <span>Total</span>
                        <strong>{euros(totals.total)}</strong>
                    </div>
                    {error && (
                        <div className="cart-error" role="alert">
                            {error}
                            {conflict && (
                                <div className="cart-error-actions">
                                    <button type="button" className="btn btn-sm" onClick={startOver}>Vaciar la cesta</button>
                                    <button type="button" className="btn btn-sm" onClick={() => {
                                        setSale(prev => ({ ...prev, requestId: newRequestId() }));
                                        setError(null);
                                        setConflict(false);
                                    }}>
                                        Es otra venta distinta
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                    <div className="seg cart-pay" role="radiogroup" aria-label="Forma de pago">
                        {([['CASH', 'Efectivo', Banknote], ['CARD', 'Tarjeta', CreditCard]] as const).map(([value, label, Icon]) => (
                            <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={paymentMethod === value}
                                className={paymentMethod === value ? 'is-active' : ''}
                                onClick={() => setPaymentMethod(value)}
                            >
                                <Icon size={16} aria-hidden="true" /> {label}
                            </button>
                        ))}
                    </div>
                    <label className="check">
                        <input type="checkbox" checked={printTicket} onChange={e => setPrintTicket(e.target.checked)} />
                        Imprimir ticket
                    </label>
                    <button
                        className="btn btn-primary btn-lg btn-block"
                        onClick={charge}
                        disabled={lines.length === 0 || busy || conflict}
                        aria-label="Cobrar"
                    >
                        {busy ? 'Registrando…' : `Cobrar ${euros(totals.total)} · ${paymentMethod === 'CARD' ? 'Tarjeta' : 'Efectivo'}`}
                    </button>
                </div>
            </aside>
            {freeAmount && <FreeAmountModal onClose={() => setFreeAmount(false)} />}
        </>
    );
};

export default Basket;
