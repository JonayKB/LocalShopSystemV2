import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PriceTier } from '../models/Item';
import { eur } from '../utils/format';

/** Tramo a medio escribir. */
export type TierDraft = { quantity: string; kind: PriceTier['kind']; price: string };

export const toDrafts = (tiers: PriceTier[] | undefined): TierDraft[] =>
    (tiers ?? []).map(t => ({ quantity: String(t.minQuantity), kind: t.kind, price: String(t.price) }));

/** Los que están en blanco se ignoran. */
export const toTiers = (drafts: TierDraft[]): PriceTier[] =>
    drafts.filter(d => d.quantity !== '' || d.price !== '')
        .map(d => ({ minQuantity: parseInt(d.quantity) || 0, kind: d.kind, price: parseFloat(d.price) || 0 }));

type Props = {
    tiers: TierDraft[];
    /** Precio normal, para enseñar el ahorro. */
    price: number;
    onChange: (tiers: TierDraft[]) => void;
};

const hintOf = (t: TierDraft, price: number): string | null => {
    const n = parseInt(t.quantity);
    const p = parseFloat(t.price);
    if (!(n >= 2) || !(p > 0) || !(price > 0)) return null;
    const normal = t.kind === 'PACK' ? price * n : price;
    if (p >= normal) return `Tiene que ser menos de lo normal (${eur(normal)})`;
    return t.kind === 'PACK'
        ? `Sale a ${eur(p / n)} la unidad en vez de ${eur(price)}`
        : `${n} unidades: ${eur(p * n)} en vez de ${eur(price * n)}`;
};

/** Precios por cantidad de la ficha: "10 o más a 0,08 €" o "3 por 10 €". */
const PriceTiersEditor = ({ tiers, price, onChange }: Props) => {
    const update = (i: number, change: Partial<TierDraft>) => onChange(tiers.map((t, k) => (k === i ? { ...t, ...change } : t)));
    return (
        <fieldset className="tiers span-2">
            <legend>Precio por cantidad (opcional)</legend>
            {tiers.map((t, i) => {
                const hint = hintOf(t, price);
                return (
                    <div className="tier" key={i}>
                        <input className="input" type="number" min={2} step={1} value={t.quantity} required
                            aria-label={`Unidades del precio ${i + 1}`} placeholder="Uds."
                            onChange={e => update(i, { quantity: e.target.value })} />
                        <select className="select" value={t.kind} aria-label={`Tipo del precio ${i + 1}`}
                            onChange={e => update(i, { kind: e.target.value as PriceTier['kind'] })}>
                            <option value="UNIT">o más, cada una a</option>
                            <option value="PACK">juntas por</option>
                        </select>
                        <input className="input" type="number" min={0.01} step={0.01} value={t.price} required
                            aria-label={`Importe del precio ${i + 1}`} placeholder="€"
                            onChange={e => update(i, { price: e.target.value })} />
                        <button type="button" className="btn-icon" onClick={() => onChange(tiers.filter((_, k) => k !== i))}
                            aria-label={`Quitar el precio ${i + 1}`}>
                            <Trash2 size={16} />
                        </button>
                        {hint && <span className="field-hint">{hint}</span>}
                    </div>
                );
            })}
            <button type="button" className="btn btn-sm" onClick={() => onChange([...tiers, { quantity: '', kind: 'UNIT', price: '' }])}>
                <Plus size={14} aria-hidden="true" /> Añadir precio por cantidad
            </button>
            {tiers.length === 0 && <span className="field-hint">Ej.: fotocopias, 10 o más a 0,08 €; imanes, 3 juntos por 10 €. Se aplica solo al vender.</span>}
        </fieldset>
    );
};

export default PriceTiersEditor;
