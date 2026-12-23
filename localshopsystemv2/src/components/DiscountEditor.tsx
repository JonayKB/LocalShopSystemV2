import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Discount } from '../utils/pricing';

type Props = {
    /** A qué se aplica, para los lectores de pantalla ("Agua", "toda la venta"). */
    target: string;
    value: Discount | null | undefined;
    onChange: (d: Discount | null) => void;
    onClose: () => void;
};

/** Descuento en % o en euros. Se aplica mientras se escribe; vacío o 0 lo quita. */
const DiscountEditor = ({ target, value, onChange, onClose }: Props) => {
    const [type, setType] = useState<Discount['type']>(value?.type ?? 'PERCENT');
    const [text, setText] = useState(value ? String(value.value) : '');

    const apply = (nextType: Discount['type'], nextText: string) => {
        setType(nextType);
        setText(nextText);
        const n = Math.round(parseFloat(nextText) * 100) / 100;
        onChange(n > 0 ? { type: nextType, value: nextType === 'PERCENT' ? Math.min(n, 100) : n } : null);
    };

    return (
        <div className="discount-editor">
            <div className="seg seg-sm" role="radiogroup" aria-label={`Tipo de descuento de ${target}`}>
                {([['PERCENT', '%'], ['AMOUNT', '€']] as const).map(([t, label]) => (
                    <button key={t} type="button" role="radio" aria-checked={type === t}
                        className={type === t ? 'is-active' : ''} onClick={() => apply(t, text)}>
                        {label}
                    </button>
                ))}
            </div>
            <input
                className="input"
                type="number"
                min={0}
                max={type === 'PERCENT' ? 100 : undefined}
                step="any"
                autoFocus
                value={text}
                placeholder={type === 'PERCENT' ? '10' : '0,50'}
                aria-label={`Descuento de ${target}`}
                onChange={e => apply(type, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') onClose(); }}
            />
            <button type="button" className="btn-icon" aria-label={`Quitar descuento de ${target}`}
                onClick={() => { onChange(null); onClose(); }}>
                <X size={16} />
            </button>
        </div>
    );
};

export default DiscountEditor;
