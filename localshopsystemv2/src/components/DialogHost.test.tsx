import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import DialogHost from './DialogHost';
import { showAlert, showConfirm } from '../utils/dialogs';

/** Abre un diálogo sin esperar a que se cierre. */
async function ask<T>(open: () => Promise<T>): Promise<Promise<T>[]> {
  let result: Promise<T>;
  await act(async () => { result = open(); });
  return [result!];
}

describe('avisos y confirmaciones', () => {
  test('el aviso espera a que se cierre y devuelve el foco', async () => {
    render(<><button>guardar</button><DialogHost /></>);
    screen.getByText('guardar').focus();
    const [closed] = await ask(() => showAlert('Producto guardado', { message: 'Todo bien' }));
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Producto guardado');
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Todo bien');
    expect(screen.getByText('Entendido')).toHaveFocus();
    fireEvent.click(screen.getByText('Entendido'));
    await closed;
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('guardar')).toHaveFocus();
  });

  test('la pregunta empieza en Cancelar y el tabulador no sale de ella', async () => {
    render(<DialogHost />);
    const [answer] = await ask(() => showConfirm('¿Borrar?', { confirmLabel: 'Borrar' }));
    expect(screen.getByText('Cancelar')).toHaveFocus();
    fireEvent.keyDown(screen.getByText('Cancelar'), { key: 'Tab' });
    expect(screen.getByText('Borrar')).toHaveFocus();
    fireEvent.keyDown(screen.getByText('Borrar'), { key: 'Tab' });
    expect(screen.getByText('Cancelar')).toHaveFocus();
    fireEvent.click(screen.getByText('Borrar'));
    expect(await answer).toBe(true);
  });

  test('Escape es no', async () => {
    render(<DialogHost />);
    const [answer] = await ask(() => showConfirm('¿Borrar?', { confirmLabel: 'Borrar' }));
    fireEvent.keyDown(screen.getByText('Cancelar'), { key: 'Escape' });
    expect(await answer).toBe(false);
  });

  test('varios a la vez salen de uno en uno; al salir del panel se cancelan', async () => {
    const view = render(<DialogHost />);
    await ask(() => showAlert('Primero'));
    const [second] = await ask(() => showConfirm('Segundo', { confirmLabel: 'Sí' }));
    expect(screen.queryByText('Segundo')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Entendido'));
    expect(screen.getByText('Segundo')).toBeInTheDocument();
    view.unmount();
    expect(await second).toBe(false);
  });
});
