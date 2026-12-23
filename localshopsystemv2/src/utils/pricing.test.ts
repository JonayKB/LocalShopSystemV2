import { PriceTier } from '../models/Item';
import { discountCents, priceOf, saleTotals } from './pricing';

const unit = (minQuantity: number, price: number): PriceTier => ({ minQuantity, kind: 'UNIT', price });
const pack = (minQuantity: number, price: number): PriceTier => ({ minQuantity, kind: 'PACK', price });
const total = (price: number, tiers: PriceTier[], quantity: number) => {
  const p = priceOf(price, tiers, quantity);
  return p.unit * quantity - p.discount;
};

const COPIES = [unit(10, 0.08), unit(50, 0.05)];
const MAGNETS = [pack(3, 10), pack(6, 18)];

// Los mismos casos que SalePricingTest.java: las dos cuentas tienen que coincidir.
describe('precio por cantidad', () => {
  test.each([[1, 10], [9, 90], [10, 80], [49, 392], [50, 250], [100, 500]])('%i fotocopias', (q, cents) => {
    expect(total(0.1, COPIES, q)).toBe(cents);
  });

  test.each([[1, 400], [2, 800], [3, 1000], [4, 1400], [5, 1800], [6, 1800], [7, 2200], [9, 2800], [12, 3600]])(
    '%i imanes en packs', (q, cents) => {
      expect(total(4, MAGNETS, q)).toBe(cents);
    });

  test('gana lo más barato y nunca se cobra más que el precio normal', () => {
    const both = [pack(3, 10), unit(5, 3)];
    expect(total(4, both, 3)).toBe(1000);
    expect(total(4, both, 6)).toBe(1800);
    expect(total(0.05, COPIES, 20)).toBe(100);
    expect(total(3, MAGNETS, 3)).toBe(900);
  });

  test('sin tramos', () => {
    expect(priceOf(1.15, undefined, 3)).toEqual({ unit: 115, discount: 0 });
  });
});

describe('descuentos', () => {
  test('porcentaje e importe', () => {
    expect(discountCents({ type: 'PERCENT', value: 10 }, 345)).toBe(35);
    expect(discountCents({ type: 'PERCENT', value: 12.5 }, 1000)).toBe(125);
    expect(discountCents({ type: 'AMOUNT', value: 1.5 }, 345)).toBe(150);
    expect(discountCents({ type: 'AMOUNT', value: 9 }, 345)).toBe(345); // nunca más que el importe
    expect(discountCents(null, 345)).toBe(0);
  });

  test('de línea y de toda la venta', () => {
    const t = saleTotals([
      { price: 1.2, quantity: 5, discount: { type: 'PERCENT', value: 10 } },
      { price: 4, quantity: 1, tiers: MAGNETS },
    ], { type: 'AMOUNT', value: 1 });
    expect(t.lines[0]).toMatchObject({ gross: 600, manual: 60, net: 540 });
    expect(t).toMatchObject({ subtotal: 940, discount: 100, total: 840 });
  });

  test('el ahorro de una línea suma cantidad y descuento', () => {
    const [l] = saleTotals([{ price: 0.1, tiers: COPIES, quantity: 20, discount: { type: 'AMOUNT', value: 0.1 } }]).lines;
    expect(l).toEqual({ unit: 8, list: 10, gross: 200, manual: 10, net: 150, saved: 50 });
  });
});
