import React from 'react';

type Props = {
    id: string;
    label: string;
    value: string;
    onChange: (v: string) => void;
    hint?: React.ReactNode;
    autoFocus?: boolean;
    required?: boolean;
    placeholder?: string;
};

/** Importe en euros. Es texto (con teclado numérico en el móvil) para admitir coma y punto. */
const MoneyInput = ({ id, label, value, onChange, hint, autoFocus, required, placeholder = '0,00' }: Props) => (
    <div className="field">
        <label htmlFor={id}>{label}</label>
        <div className="input-suffix">
            <input className="input" id={id} type="text" inputMode="decimal" autoComplete="off" maxLength={10} value={value}
                placeholder={placeholder} autoFocus={autoFocus} required={required}
                onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))} />
            <span>€</span>
        </div>
        {hint && <span className="field-hint">{hint}</span>}
    </div>
);

export default MoneyInput;
