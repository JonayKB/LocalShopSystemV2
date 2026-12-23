import { vi, MockInstance } from 'vitest';
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ItemsScreen from './ItemsScreen';
import DialogHost from '../components/DialogHost';
import MainContextProvider from '../components/MainContextProvider';
import CategoryRepository from '../repositories/CategoryRepository';
import ItemRepository from '../repositories/ItemRepository';
import Item from '../models/Item';
import { api } from '../utils/api';
import { setTokens } from '../utils/authStorage';

vi.mock('../components/CategoryManager', () => ({ default: () => null }));

const agua: Item = { id: 8410001, name: 'Agua', price: 1.2, categoryId: 1, image: '', stock: 5, bareMinimun: 2, net: 0.5, ignoreStock: false };

describe('Productos: lector de códigos', () => {
  let getItem: MockInstance;
  const scan = async (code: string) => {
    const calls = getItem.mock.calls.length;
    [...code, 'Enter'].forEach(key => fireEvent.keyDown(document.body, { key }));
    await waitFor(() => expect(getItem).toHaveBeenCalledTimes(calls + 1));
    await act(async () => undefined);
  };

  beforeEach(() => {
    localStorage.clear();
    setTokens({ accessToken: 't', refreshToken: 'r' });
    // La API responde con el cuerpo vacío si el código no existe.
    getItem = vi.spyOn(ItemRepository.prototype, 'getItemById').mockImplementation(async id => (Number(id) === agua.id ? agua : '' as any));
    vi.spyOn(ItemRepository.prototype, 'getPriceHistory').mockResolvedValue([]);
    vi.spyOn(ItemRepository.prototype, 'getStockMovements').mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 15 });
    vi.spyOn(CategoryRepository.prototype, 'getCategories').mockResolvedValue([]);
    vi.spyOn(api, 'get').mockResolvedValue({ data: { content: [], totalPages: 0, number: 0, first: true, last: true } });
    render(<MemoryRouter><MainContextProvider><ItemsScreen /><DialogHost /></MainContextProvider></MemoryRouter>);
  });
  afterEach(() => vi.restoreAllMocks());

  test('un código que no existe abre el alta con el código puesto', async () => {
    await scan('8410999');
    expect(screen.getByRole('dialog', { name: 'Nuevo producto' })).toBeInTheDocument();
    expect(screen.getByLabelText('Código')).toHaveValue('8410999');

    // Otra lectura no pisa lo que se está escribiendo.
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Zumo' } });
    await scan(String(agua.id));
    expect(screen.getByLabelText('Código')).toHaveValue('8410999');
    expect(screen.getByLabelText('Nombre')).toHaveValue('Zumo');
  });

  test('uno que existe abre su ficha', async () => {
    await scan(String(agua.id));
    expect(screen.getByRole('dialog', { name: 'Editar producto' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Agua');
  });

  test('si falla la conexión avisa, sin dar por hecho que no existe', async () => {
    getItem.mockRejectedValue(new Error('Network Error'));
    await scan('8410999');
    expect(await screen.findByText('No se pudo buscar el producto')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
