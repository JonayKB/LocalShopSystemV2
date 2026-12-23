import { vi, MockInstance } from 'vitest';
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Basket from './Basket';
import MainContextProvider, { MainContext } from './MainContextProvider';
import TradeRepository from '../repositories/TradeRepository';
import ItemRepository from '../repositories/ItemRepository';
import Item from '../models/Item';

const agua = { id: 1001, name: 'Agua', price: 1.2, categoryId: 1 } as Item;
const copia = { id: 1002, name: 'Fotocopia', price: 0.1, categoryId: 2, priceTiers: [{ minQuantity: 10, kind: 'UNIT', price: 0.08 }] } as Item;

const Buttons = () => {
  const { addItemToBasket, setToken } = React.useContext(MainContext);
  return (
    <>
      <button onClick={() => setToken('t')}>entrar</button>
      <button onClick={() => addItemToBasket(agua)}>más agua</button>
      <button onClick={() => addItemToBasket(copia)}>más copias</button>
    </>
  );
};

const mount = () => render(
  <MemoryRouter>
    <MainContextProvider><Buttons /><Basket /></MainContextProvider>
  </MemoryRouter>
);
const charge = () => fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }));
const httpError = (status: number, data: string) => Object.assign(new Error(), { response: { status, data } });

describe('Cesta', () => {
  let create: MockInstance;
  let getItem: MockInstance;
  const sentIds = () => create.mock.calls.map(c => (c[0] as any).requestId);

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    create = vi.spyOn(TradeRepository.prototype, 'createTrade');
    getItem = vi.spyOn(ItemRepository.prototype, 'getItemById').mockImplementation(async id => (id === '1001' ? agua : copia));
  });
  afterEach(() => vi.restoreAllMocks());

  test('si se corta la conexión, cobrar otra vez manda el mismo identificador', async () => {
    create.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce({ id: 1, invoiceNumber: 'T-000001', replayed: true });
    mount();
    fireEvent.click(screen.getByText('más agua'));
    charge();
    expect(await screen.findByRole('alert')).toHaveTextContent('no se duplicará');
    charge();
    expect(await screen.findByText(/T-000001 ya estaba guardada/)).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(2);
    expect(sentIds()[1]).toBe(sentIds()[0]);
    expect(create.mock.calls[0][1]).toMatchObject({ expectedTotal: 1.2, paymentMethod: 'CASH' });
    expect(screen.queryByLabelText('Cantidad de Agua')).not.toBeInTheDocument();
  });

  test('un doble clic cobra una sola vez y la venta siguiente estrena identificador', async () => {
    let finish: (v: any) => void = () => undefined;
    create.mockImplementationOnce(() => new Promise(r => { finish = r; })).mockResolvedValue({ id: 2 });
    mount();
    fireEvent.click(screen.getByText('más agua'));
    charge();
    charge();
    expect(create).toHaveBeenCalledTimes(1);
    await act(async () => finish({ id: 1 }));
    fireEvent.click(screen.getByText('más agua'));
    charge();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(sentIds()[1]).not.toBe(sentIds()[0]);
  });

  test('la cesta sigue ahí tras recargar, con precios al día', async () => {
    const first = mount();
    fireEvent.click(screen.getByText('más agua'));
    fireEvent.click(screen.getByText('más agua'));
    first.unmount();

    getItem.mockResolvedValue({ ...agua, price: 1.5 });
    mount();
    fireEvent.click(screen.getByText('entrar'));
    expect(screen.getByLabelText('Cantidad de Agua')).toHaveValue(2);
    expect(await screen.findByText(/^Cobrar 3,00/)).toBeInTheDocument();
  });

  test('si la venta anterior se guardó y la cesta es otra, hay que decidir', async () => {
    create.mockRejectedValueOnce(httpError(409, 'La venta anterior sí se guardó: T-000012, 4,80 €.')).mockResolvedValueOnce({ id: 13 });
    mount();
    fireEvent.click(screen.getByText('más agua'));
    charge();
    expect(await screen.findByRole('alert')).toHaveTextContent('T-000012');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
    fireEvent.click(screen.getByText('Es otra venta distinta'));
    charge();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(sentIds()[1]).not.toBe(sentIds()[0]);
  });

  test('si cambió un precio, no cobra: actualiza la cesta y avisa', async () => {
    create.mockRejectedValueOnce(httpError(412, 'El total ha cambiado: ahora son 1,50 €.'));
    mount();
    fireEvent.click(screen.getByText('más agua'));
    getItem.mockResolvedValue({ ...agua, price: 1.5 });
    charge();
    expect(await screen.findByRole('alert')).toHaveTextContent('ha cambiado');
    expect(await screen.findByText(/^Cobrar 1,50/)).toBeInTheDocument();
  });

  test('precio por cantidad, descuentos e importe libre llegan al servidor', async () => {
    create.mockResolvedValue({ id: 1 });
    mount();
    fireEvent.click(screen.getByText('más copias'));
    fireEvent.change(screen.getByLabelText('Cantidad de Fotocopia'), { target: { value: '20' } });
    expect(screen.getByText(/Por cantidad/)).toHaveTextContent('0,40');
    fireEvent.click(screen.getByLabelText('Descuento de Fotocopia'));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Descuento de Fotocopia' }), { target: { value: '10' } });
    fireEvent.click(screen.getByText('Importe libre'));
    fireEvent.change(screen.getByLabelText('Importe (€)'), { target: { value: '2.5' } });
    fireEvent.change(screen.getByLabelText(/Qué es/), { target: { value: 'Encuadernación' } });
    fireEvent.click(screen.getByText('Añadir a la venta'));
    fireEvent.click(screen.getByText('Descuento a toda la venta'));
    fireEvent.click(screen.getByRole('radio', { name: '€' }));
    fireEvent.change(screen.getByLabelText('Descuento de toda la venta'), { target: { value: '1' } });
    expect(screen.getByText(/^Cobrar 2,94/)).toBeInTheDocument(); // 1,60 - 0,16 + 2,50 - 1
    charge();
    await waitFor(() => expect(create).toHaveBeenCalled());
    const [sale, options] = create.mock.calls[0] as any;
    expect(sale.lines[0]).toMatchObject({ quantity: 20, discount: { type: 'PERCENT', value: 10 } });
    expect(sale.lines[1]).toMatchObject({ quantity: 1, free: { description: 'Encuadernación', unitPrice: 2.5, categoryId: null } });
    expect(sale.discount).toEqual({ type: 'AMOUNT', value: 1 });
    expect(options.expectedTotal).toBe(2.94);
  });

  test('un código escaneado con el cursor en la cantidad no cambia la cantidad', () => {
    mount();
    fireEvent.click(screen.getByText('entrar'));
    fireEvent.click(screen.getByText('más agua'));
    const input = screen.getByLabelText('Cantidad de Agua') as HTMLInputElement;
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    for (const key of '8410000000001') {
      now += 6;
      if (fireEvent.keyDown(input, { key })) fireEvent.change(input, { target: { value: input.value + key } });
    }
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue(1);
  });
});
