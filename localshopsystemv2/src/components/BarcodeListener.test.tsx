import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { vi } from 'vitest';
import BarcodeListener from './BarcodeListener';
import { MainContext } from './MainContextProvider';

const CODE = '8410000000001';
let now = 0;

/** Teclea como un navegador: si nadie lo impide, la cifra acaba escrita en el campo. */
function type(el: Element, keys: string, ms: number) {
  for (const key of keys) {
    now += ms;
    const goesOn = fireEvent.keyDown(el, { key });
    if (goesOn && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      fireEvent.change(el, { target: { value: el.value + key } });
    }
  }
}
function enter(el: Element, ms = 5) {
  now += ms;
  return fireEvent.keyDown(el, { key: 'Enter' });
}

const Form = ({ onScan }: { onScan: (c: string) => void }) => {
  const [quantity, setQuantity] = useState('2');
  const [note, setNote] = useState('Para Ana');
  const [search, setSearch] = useState('');
  return (
    <MainContext.Provider value={{ token: 't' } as any}>
      <BarcodeListener handleBarcodeScan={onScan} />
      <input type="number" aria-label="cantidad" value={quantity} onChange={e => setQuantity(e.target.value)} />
      <textarea aria-label="nota" value={note} onChange={e => setNote(e.target.value)} />
      <input data-barcode-entry="" aria-label="buscar" value={search} onChange={e => setSearch(e.target.value)} />
      <button>Quitar uno</button>
    </MainContext.Provider>
  );
};

describe('lector de códigos de barras', () => {
  const onScan = vi.fn();
  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

  beforeEach(() => {
    now = 100_000;
    onScan.mockReset();
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    render(<Form onScan={onScan} />);
  });
  afterEach(() => vi.restoreAllMocks());

  test.each(['cantidad', 'nota', 'buscar'])('no escribe el código en «%s»', name => {
    const before = field(name).value;
    type(field(name), CODE, 8);
    expect(field(name).value).toBe(before); // ya antes del Intro
    enter(field(name));
    expect(field(name).value).toBe(before);
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith(CODE);
  });

  test('un lector lento tampoco: ese número no es una cantidad', () => {
    type(field('cantidad'), CODE, 120);
    enter(field('cantidad'), 120);
    expect(field('cantidad').value).toBe('2');
    expect(onScan).toHaveBeenCalledWith(CODE);
  });

  test('una pausa suelta en mitad de la lectura no parte el código', () => {
    type(field('cantidad'), CODE.slice(0, 7), 10);
    type(field('cantidad'), CODE.slice(7, 8), 180);
    type(field('cantidad'), CODE.slice(8), 10);
    enter(field('cantidad'));
    expect(field('cantidad').value).toBe('2');
    expect(onScan).toHaveBeenCalledWith(CODE);
  });

  test('escribir una cantidad a mano funciona igual que siempre', () => {
    fireEvent.change(field('cantidad'), { target: { value: '' } });
    type(field('cantidad'), '125', 90);
    enter(field('cantidad'), 90);
    expect(field('cantidad').value).toBe('125');
    expect(onScan).not.toHaveBeenCalled();
  });

  test('lo escrito a mano antes de escanear se conserva y no se mezcla con el código', () => {
    fireEvent.change(field('cantidad'), { target: { value: '' } });
    type(field('cantidad'), '12', 150);
    now += 600;
    type(field('cantidad'), CODE, 8);
    enter(field('cantidad'));
    expect(field('cantidad').value).toBe('12');
    expect(onScan).toHaveBeenCalledWith(CODE);
  });

  test('el Intro del lector no pulsa el botón que tenga el foco', () => {
    const button = screen.getByRole('button');
    type(button, CODE, 8);
    expect(enter(button)).toBe(false); // preventDefault: el navegador no genera el clic
    expect(onScan).toHaveBeenCalledWith(CODE);
    expect(enter(button)).toBe(true); // un Intro normal sí
  });

  test('teclear el código a mano vale en el buscador y sin campo, pero no en una nota', () => {
    type(field('buscar'), CODE, 200);
    enter(field('buscar'), 300);
    expect(onScan).toHaveBeenCalledTimes(1);
    type(document.body, '12345', 400);
    enter(document.body, 400);
    expect(onScan).toHaveBeenLastCalledWith('12345');
    type(field('nota'), '922380000', 200);
    enter(field('nota'), 200);
    expect(onScan).toHaveBeenCalledTimes(2);
    expect(field('nota').value).toBe('Para Ana922380000');
  });

  test('ignora números cortos y teclas mezcladas', () => {
    type(document.body, '1234', 8);
    enter(document.body);
    type(document.body, '123a4567', 8);
    enter(document.body);
    expect(onScan).not.toHaveBeenCalled();
  });
});

test('within: solo atiende dentro de su zona', () => {
  const onScan = vi.fn();
  const Zone = () => {
    const ref = React.useRef<HTMLDivElement>(null);
    return (
      <MainContext.Provider value={{ token: 't' } as any}>
        <div ref={ref}><input aria-label="dentro" defaultValue="" /></div>
        <input aria-label="fuera" defaultValue="" />
        <BarcodeListener handleBarcodeScan={onScan} within={ref} />
      </MainContext.Provider>
    );
  };
  render(<Zone />);
  act(() => {
    type(screen.getByLabelText('fuera'), CODE, 5);
    enter(screen.getByLabelText('fuera'));
  });
  expect(onScan).not.toHaveBeenCalled();
});
