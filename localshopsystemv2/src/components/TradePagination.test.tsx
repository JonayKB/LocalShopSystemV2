import { vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import TradePagination from './TradePagination';
import { refundCents } from './RefundModal';
import { MainContext } from './MainContextProvider';
import TradeRepository from '../repositories/TradeRepository';
import Trade from '../models/Trade';

const line = (id: number, description: string, quantity: number, lineTotal: number, extra = {}) =>
  ({ id, itemId: id, description, quantity, unitPrice: lineTotal / quantity, taxRate: 7, taxBase: 0, taxAmount: 0, lineTotal, discount: 0, refundedQuantity: 0, refundedTotal: 0, ...extra });

const sale = {
  id: 7, invoiceNumber: 'T-000007', date: '2025-06-02T10:00:00Z', status: 'ISSUED', paymentMethod: 'CARD', items: [],
  total: 7, totalBase: 6.54, totalTax: 0.46, refundedTotal: 0,
  lines: [line(1, 'Agua', 5, 6), line(2, 'Pan', 1, 1)],
} as unknown as Trade;

const page = (content: Trade[]) => ({ content, totalElements: content.length, totalPages: 1, number: 0, first: true, last: true, size: 12 }) as any;

describe('Ventas', () => {
  const show = () => render(<MainContext.Provider value={{ token: 't' } as any}><TradePagination token="t" /></MainContext.Provider>);
  afterEach(() => vi.restoreAllMocks());

  test('busca por texto y fechas', async () => {
    const search = vi.spyOn(TradeRepository.prototype, 'search').mockResolvedValue(page([sale]));
    show();
    await screen.findByText('T-000007');
    fireEvent.change(screen.getByLabelText('Buscar ventas'), { target: { value: 'imán' } });
    await waitFor(() => expect(search).toHaveBeenLastCalledWith({ q: 'imán', from: '', to: '' }, 0, 12));
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2025-06-01' } });
    await waitFor(() => expect(search).toHaveBeenLastCalledWith({ q: 'imán', from: '2025-06-01', to: '' }, 0, 12));
    fireEvent.click(screen.getByText('Quitar filtros'));
    await waitFor(() => expect(search).toHaveBeenLastCalledWith({ q: '', from: '', to: '' }, 0, 12));
  });

  test('devuelve parte de una venta y repetir tras un corte no la duplica', async () => {
    vi.spyOn(TradeRepository.prototype, 'search').mockResolvedValue(page([sale]));
    const refund = vi.spyOn(TradeRepository.prototype, 'refund')
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ id: 8, invoiceNumber: 'R-000001', total: -2.4, items: [] } as any);
    show();
    fireEvent.click(await screen.findByText('Devolver productos'));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Unidades a devolver de Agua'), { target: { value: '2' } });
    fireEvent.click(dialog.getByLabelText(/Vuelve al stock/));
    const send = dialog.getByRole('button', { name: /^Devolver 2,40/ });
    fireEvent.click(send);
    expect(await dialog.findByRole('alert')).toHaveTextContent('no se duplicará');
    fireEvent.click(send);
    expect(await screen.findByText(/R-000001 guardada/)).toHaveTextContent('2,40');
    const [first, second] = refund.mock.calls.map(c => c[1]);
    expect(first).toMatchObject({ lines: [{ lineId: 1, quantity: 2 }], paymentMethod: 'CARD', restock: false });
    expect(second).toEqual(first);
  });

  test('una venta con devoluciones no ofrece anular; reimprime y avisa si falla', async () => {
    const partial = { ...sale, refundedTotal: 1.2, lines: [{ ...sale.lines![0], refundedQuantity: 1, refundedTotal: 1.2 }, sale.lines![1]] } as Trade;
    vi.spyOn(TradeRepository.prototype, 'search').mockResolvedValue(page([partial]));
    vi.spyOn(TradeRepository.prototype, 'reprint').mockRejectedValue({ response: { status: 503, data: 'No se encuentra la impresora' } });
    show();
    expect(await screen.findByText('Devuelta en parte')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Anular venta/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Reimprimir ticket'));
    expect(await screen.findByText('No se encuentra la impresora')).toBeInTheDocument();
  });

  test('el importe a devolver cuadra al céntimo aunque se devuelva en varias veces', () => {
    // 10,00 € entre 3: 3,33 + 3,34 + 3,33
    let done = 0;
    let total = 0;
    const parts = [1, 2, 3].map(() => {
      const c = refundCents(line(1, 'Imán', 3, 10, { refundedQuantity: done, refundedTotal: total / 100 }) as any, 1);
      done += 1;
      total += c;
      return c;
    });
    expect(parts).toEqual([333, 334, 333]);
  });
});
