import { vi, MockInstance } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DialogHost from './DialogHost';
import MainContextProvider, { MainContext } from './MainContextProvider';
import ItemsScreen from '../screens/ItemsScreen';
import AdminHomeScreen from '../screens/AdminHomeScreen';
import CashRepository from '../repositories/CashRepository';
import CategoryRepository from '../repositories/CategoryRepository';
import ItemRepository from '../repositories/ItemRepository';
import Item from '../models/Item';
import { setTokens } from '../utils/authStorage';
import { api } from '../utils/api';

vi.mock('./CategoryManager', () => ({ default: () => null }));

const agua: Item = { id: 10010, name: 'Agua', price: 1.2, categoryId: 1, image: '', stock: 0, bareMinimun: 2, net: 0.5, ignoreStock: false };
const pan: Item = { ...agua, id: 10020, name: 'Pan', hidden: true };

const Sale = () => {
  const { sale } = React.useContext(MainContext);
  return <output>{sale.lines.map(l => `${l.quantity} ${l.item?.name}`).join()}</output>;
};
const mount = (screen: React.ReactNode) => render(
  <MemoryRouter><MainContextProvider>{screen}<Sale /><DialogHost /></MainContextProvider></MemoryRouter>
);

describe('Borrar productos', () => {
  let items: Item[];
  let hide: MockInstance;
  let restore: MockInstance;

  beforeEach(() => {
    localStorage.clear();
    setTokens({ accessToken: 't', refreshToken: 'r' });
    items = [agua, pan];
    const setHidden = async (id: number, hidden: boolean) => { items = items.map(i => (i.id === id ? { ...i, hidden } : i)); };
    hide = vi.spyOn(ItemRepository.prototype, 'hide').mockImplementation(id => setHidden(id, true));
    restore = vi.spyOn(ItemRepository.prototype, 'restore').mockImplementation(id => setHidden(id, false));
    vi.spyOn(ItemRepository.prototype, 'getPriceHistory').mockResolvedValue([]);
    vi.spyOn(ItemRepository.prototype, 'getStockMovements').mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 15 });
    vi.spyOn(ItemRepository.prototype, 'getQuick').mockResolvedValue([]);
    vi.spyOn(CategoryRepository.prototype, 'getCategories').mockResolvedValue([]);
    vi.spyOn(CashRepository.prototype, 'current').mockResolvedValue({ session: null } as any);
    vi.spyOn(api, 'get').mockImplementation(async (url: string, config?: any) => {
      const code = /^items\/(\d+)$/.exec(url)?.[1];
      if (code) return { data: items.find(i => i.id === Number(code)) ?? '' };
      const content = items.filter(i => !!i.hidden === config.params.hidden);
      return { data: { content, totalPages: 1, number: 0, first: true, last: true } };
    });
  });
  afterEach(() => vi.restoreAllMocks());

  test('desde su ficha, con confirmación; luego sale en Borrados y se recupera', async () => {
    mount(<ItemsScreen />);
    fireEvent.click(await screen.findByText('Agua'));
    expect(screen.queryByText('Pan')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(hide).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar producto' }));
    await waitFor(() => expect(screen.queryByText('Agua')).not.toBeInTheDocument());
    expect(hide).toHaveBeenCalledWith(agua.id);

    fireEvent.click(screen.getByRole('button', { name: 'Borrados' }));
    fireEvent.click(await screen.findByText('Agua'));
    expect(screen.queryByText('Agotado')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar' }));
    expect(await screen.findByText('Producto recuperado')).toBeInTheDocument();
    expect(restore).toHaveBeenCalledWith(agua.id);
  });

  test('en Nueva venta no se encuentra ni por código; en Productos, sí', async () => {
    const search = (text: string) => fireEvent.change(screen.getByLabelText('Buscar productos'), { target: { value: text } });
    const { unmount } = mount(<AdminHomeScreen />);
    search(String(pan.id));
    expect(await screen.findByText('No hay productos')).toBeInTheDocument();
    unmount();

    mount(<ItemsScreen />);
    search(String(pan.id));
    expect(await screen.findByText('Pan')).toBeInTheDocument();
    expect(screen.getByText('Borrado')).toBeInTheDocument();
  });

  test('al escanear uno borrado se ofrece recuperarlo antes de venderlo', async () => {
    mount(<AdminHomeScreen />);
    const scan = () => [...String(pan.id), 'Enter'].forEach(key => fireEvent.keyDown(document.body, { key }));
    scan();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(restore).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('');

    scan();
    fireEvent.click(await screen.findByRole('button', { name: 'Recuperar y vender' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1 Pan'));
    expect(restore).toHaveBeenCalledWith(pan.id);
  });
});
