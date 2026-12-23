import { vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TodayCash from './TodayCash';
import { MainContext } from '../components/MainContextProvider';
import CashRepository from '../repositories/CashRepository';
import GraphRepository from '../repositories/GraphRepository';
import { CashSession } from '../models/Cash';
import { countCents, parseCents } from '../utils/money';

const session: CashSession = {
  id: 1, status: 'OPEN', openedAt: '2025-06-02T08:00:00Z', openedBy: 'admin', openingFloat: 50, closedAt: null, closedBy: null,
  salesCount: 3, cashSales: 30, cardSales: 12, cashRefunds: 2.4, cardRefunds: 0, cashCancelled: 0, cardCancelled: 0,
  movementsIn: 0, movementsOut: 10, expectedCash: 67.6, countedCash: null, difference: null, expectedCard: 12, countedCard: null,
  cardDifference: null, nextFloat: null, note: null,
  movements: [{ id: 1, type: 'OUT', amount: 10, reason: 'Pan', createdAt: '2025-06-02T09:00:00Z', createdBy: 'admin' }],
};

const show = () => render(
  <MemoryRouter><MainContext.Provider value={{ token: 't' } as any}><TodayCash /></MainContext.Provider></MemoryRouter>
);

describe('Caja', () => {
  beforeEach(() => {
    vi.spyOn(GraphRepository.prototype, 'summary').mockRejectedValue(new Error());
    vi.spyOn(GraphRepository.prototype, 'byCategory').mockRejectedValue(new Error());
    vi.spyOn(CashRepository.prototype, 'history').mockResolvedValue({ content: [], totalPages: 0, number: 0 } as any);
  });
  afterEach(() => vi.restoreAllMocks());

  test('se abre con el fondo que se dejó ayer', async () => {
    vi.spyOn(CashRepository.prototype, 'current').mockResolvedValue({ session: null, suggestedFloat: 50 });
    const open = vi.spyOn(CashRepository.prototype, 'open').mockResolvedValue(session);
    show();
    await waitFor(() => expect(screen.getByLabelText('Fondo inicial')).toHaveValue('50,00'));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }));
    expect(await screen.findByText('Caja abierta')).toBeInTheDocument();
    expect(open).toHaveBeenCalledWith(50);
  });

  test('cierra contando billetes: enseña el descuadre antes de guardar', async () => {
    vi.spyOn(CashRepository.prototype, 'current').mockResolvedValue({ session, suggestedFloat: null });
    const close = vi.spyOn(CashRepository.prototype, 'close').mockResolvedValue({ ...session, status: 'CLOSED', difference: -2.6 });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar caja' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByText('Contar billetes y monedas'));
    fireEvent.change(dialog.getByLabelText('50 €'), { target: { value: '1' } });
    fireEvent.change(dialog.getByLabelText('5 €'), { target: { value: '3' } });
    expect(dialog.getByLabelText('Efectivo contado en el cajón')).toHaveValue('65,00');
    expect(dialog.getByRole('status')).toHaveTextContent(/Faltan 2,60/);
    fireEvent.change(dialog.getByLabelText(/Fondo para mañana/), { target: { value: '70' } });
    expect(dialog.getByRole('button', { name: 'Cerrar caja' })).toBeDisabled(); // más de lo que hay
    fireEvent.change(dialog.getByLabelText(/Fondo para mañana/), { target: { value: '50' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Cerrar caja' }));
    await waitFor(() => expect(close).toHaveBeenCalledWith({ countedCash: 65, countedCard: undefined, nextFloat: 50, note: undefined, print: true }));
    expect(await screen.findByText(/Caja cerrada/)).toHaveTextContent(/Faltan 2,60/);
  });

  test('retirar dinero pide importe y motivo', async () => {
    vi.spyOn(CashRepository.prototype, 'current').mockResolvedValue({ session, suggestedFloat: null });
    const move = vi.spyOn(CashRepository.prototype, 'move').mockResolvedValue(session);
    show();
    fireEvent.click(await screen.findByText('Retirar dinero'));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Importe'), { target: { value: '12,5' } });
    expect(dialog.getByRole('button', { name: 'Retirar' })).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Motivo'), { target: { value: 'Proveedor' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(move).toHaveBeenCalledWith('OUT', 12.5, 'Proveedor'));
  });
});

test('importes escritos a mano y recuento', () => {
  expect(['12,5', '12.50', '0', '', '1,234', 'abc'].map(parseCents)).toEqual([1250, 1250, 0, null, null, null]);
  expect(countCents({ 5000: 2, 10: 3 })).toBe(10030);
});
