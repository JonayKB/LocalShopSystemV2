import { PriceTier } from '../models/Item';

/**
 * Cuentas de la venta en curso, para enseñar el total antes de cobrar. El servidor las repite
 * (SalePricing.java) y es quien manda: si se cambia una regla aquí, hay que cambiarla allí.
 * Todo en céntimos enteros, para no arrastrar errores de decimales.
 */

export type Discount = { type: 'PERCENT' | 'AMOUNT'; value: number };

export const toCents = (euros: number): number => Math.round((euros + Number.EPSILON) * 100);

/** Precio de una línea: importe = unit * cantidad - discount. */
export type Priced = { unit: number; discount: number };

/**
 * La opción más barata entre el precio normal, el mejor precio por unidad que alcance la cantidad
 * y los packs (los que quepan, y el resto al precio normal).
 */
export function priceOf(price: number, tiers: PriceTier[] | null | undefined, quantity: number): Priced {
  const list = toCents(price);
  let best: Priced = { unit: list, discount: 0 };
  let bestTotal = list * quantity;
  for (const t of tiers ?? []) {
    const unit = toCents(t.price);
    if (t.kind === 'UNIT' && quantity >= t.minQuantity && unit * quantity < bestTotal) {
      best = { unit, discount: 0 };
      bestTotal = unit * quantity;
    }
  }
  const packs = (tiers ?? []).filter(t => t.kind === 'PACK').sort((a, b) => b.minQuantity - a.minQuantity);
  let left = quantity;
  let packTotal = 0;
  for (const p of packs) {
    const times = Math.floor(left / p.minQuantity);
    packTotal += times * toCents(p.price);
    left -= times * p.minQuantity;
  }
  packTotal += left * list;
  return packTotal < bestTotal ? { unit: list, discount: list * quantity - packTotal } : best;
}

/** Céntimos que descuenta {@code d} de un importe. Nunca más que el propio importe. */
export function discountCents(d: Discount | null | undefined, amount: number): number {
  if (!d || !(d.value > 0)) return 0;
  const cents = d.type === 'PERCENT'
    ? Math.floor((amount * Math.round(d.value * 100) + 5000) / 10000) // redondeo hacia arriba en el medio céntimo
    : toCents(d.value);
  return Math.min(cents, amount);
}

export type PricedLine = {
  /** Precio por unidad aplicado y el de la ficha. */
  unit: number;
  list: number;
  /** Importe a precio de ficha, lo que se ahorra (cantidad + descuento) y lo que se cobra. */
  gross: number;
  saved: number;
  net: number;
  /** Parte del ahorro que viene del descuento puesto a mano. */
  manual: number;
};

export type LineInput = { price: number; tiers?: PriceTier[] | null; quantity: number; discount?: Discount | null };

export function priceLine(l: LineInput): PricedLine {
  const { unit, discount } = priceOf(l.price, l.tiers, l.quantity);
  const list = toCents(l.price);
  const before = unit * l.quantity - discount;
  const manual = discountCents(l.discount, before);
  const gross = list * l.quantity;
  return { unit, list, gross, manual, net: before - manual, saved: gross - before + manual };
}

export type SaleTotals = { lines: PricedLine[]; subtotal: number; discount: number; total: number };

export function saleTotals(lines: LineInput[], discount?: Discount | null): SaleTotals {
  const priced = lines.map(priceLine);
  const subtotal = priced.reduce((n, l) => n + l.net, 0);
  const off = discountCents(discount, subtotal);
  return { lines: priced, subtotal, discount: off, total: subtotal - off };
}

/** "10 o más: 0,08 € / ud." o "3 por 10,00 €". */
export const tierLabel = (t: PriceTier, eur: (n: number) => string): string =>
  t.kind === 'PACK' ? `${t.minQuantity} por ${eur(t.price)}` : `${t.minQuantity} o más: ${eur(t.price)} / ud.`;
