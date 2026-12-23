import Item from '../models/Item';
import { addFree, addItem, emptySale, loadSale, MAX_QUANTITY, refreshItems, saveSale, setLineDiscount, setQuantity } from './basket';

const agua = { id: 1001, name: 'Agua', price: 1.2 } as Item;
const pan = { id: 1002, name: 'Pan', price: 1 } as Item;

describe('venta en curso', () => {
  beforeEach(() => localStorage.clear());

  test('suma unidades, cambia cantidades y quita líneas', () => {
    let s = addItem(addItem(addItem(emptySale(), agua), pan), agua);
    expect(s.lines.map(l => [l.item?.id, l.quantity])).toEqual([[1001, 2], [1002, 1]]);
    s = setQuantity(s, s.lines[0].key, 5);
    s = setQuantity(s, s.lines[1].key, 0);
    expect(s.lines.map(l => [l.item?.id, l.quantity])).toEqual([[1001, 5]]);
  });

  test('una cantidad imposible (un código de barras) se recorta', () => {
    const s = addItem(emptySale(), agua);
    expect(setQuantity(s, s.lines[0].key, 8410000000001).lines[0].quantity).toBe(MAX_QUANTITY);
  });

  test('cada importe libre es su propia línea', () => {
    const free = { description: 'Copia', unitPrice: 0.35, categoryId: null };
    const s = addFree(addFree(emptySale(), free), free);
    expect(s.lines).toHaveLength(2);
    expect(s.lines[0].key).not.toBe(s.lines[1].key);
  });

  test('se recupera entera tras recargar, con el mismo identificador de cobro', () => {
    let s = addFree(addItem(emptySale(), agua), { description: 'Varios', unitPrice: 2, categoryId: 3 });
    s = setLineDiscount({ ...s, discount: { type: 'AMOUNT', value: 1 } }, s.lines[0].key, { type: 'PERCENT', value: 10 });
    saveSale(s);
    expect(loadSale()).toEqual(s);
  });

  test('al vaciarse no queda nada guardado y la siguiente venta estrena identificador', () => {
    const s = addItem(emptySale(), agua);
    saveSale(s);
    saveSale({ ...s, lines: [] });
    const next = loadSale();
    expect(next.lines).toEqual([]);
    expect(next.requestId).not.toBe(s.requestId);
  });

  test('datos dañados o de otra versión no rompen la caja', () => {
    localStorage.setItem('kiosco.sale.v1', '{roto');
    expect(loadSale().lines).toEqual([]);
    localStorage.setItem('kiosco.sale.v1', JSON.stringify({ requestId: 'x', discount: 'nada', lines: [
      { key: 'item:1', item: { id: 1 }, quantity: 1 },
      { key: 'item:2', item: agua, quantity: -3 },
      { key: 'item:1001', item: agua, quantity: 2 },
    ] }));
    expect(loadSale()).toEqual({ requestId: 'x', discount: null, lines: [{ key: 'item:1001', item: agua, quantity: 2 }] });
  });

  test('actualiza precios y quita productos borrados', () => {
    const s = addItem(addItem(emptySale(), agua), pan);
    const next = refreshItems(s, new Map<number, Item | null>([[1001, { ...agua, price: 1.5 }], [1002, null]]));
    expect(next.lines.map(l => [l.item?.id, l.item?.price])).toEqual([[1001, 1.5]]);
  });
});
