import { vi, MockInstance } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SiteScreen from './SiteScreen';
import DialogHost from '../components/DialogHost';
import SiteRepository from '../repositories/SiteRepository';
import ImageRespository from '../repositories/ImageRepository';
import { SitePage } from '../models/Site';

const page = (): SitePage => ({
  header: { subtitle: 'Hola', location: 'Aquí', sectionsTitle: 'Secciones' },
  sections: [
    { id: 1, title: 'Imanes', tag: null, icon: 'magnet', note: null, images: [], visible: true, lines: [{ text: 'Brillantes', style: 'NORMAL' }] },
    { id: 2, title: 'Helados', tag: 'Eco', icon: 'ice-cream', note: null, images: [], visible: false, lines: [{ text: 'Kalise', style: 'NORMAL' }] },
  ],
});

describe('Secciones web', () => {
  let save: MockInstance;
  let reorder: MockInstance;
  beforeEach(async () => {
    vi.spyOn(SiteRepository.prototype, 'getAll').mockImplementation(async () => page());
    save = vi.spyOn(SiteRepository.prototype, 'saveSection').mockImplementation(async s => s);
    reorder = vi.spyOn(SiteRepository.prototype, 'reorder').mockResolvedValue([]);
    render(<MemoryRouter><SiteScreen /><DialogHost /></MemoryRouter>);
    await screen.findByText('Imanes');
  });
  afterEach(() => vi.restoreAllMocks());

  test('edita textos, enlace e icono y añade una foto', async () => {
    const upload = vi.spyOn(ImageRespository.prototype, 'uploadImage').mockResolvedValue('subida.jpg');
    fireEvent.click(screen.getByLabelText('Editar Imanes'));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('radio', { name: 'Estrella' }));
    fireEvent.click(dialog.getByText('Añadir texto'));
    fireEvent.change(dialog.getByLabelText('Texto 2'), { target: { value: 'Escríbenos' } });
    fireEvent.change(dialog.getByLabelText('Estilo del texto 2'), { target: { value: 'HIGHLIGHT' } });
    fireEvent.change(dialog.getByLabelText('Enlace del texto 2'), { target: { value: 'ana@kiosco.es' } });
    fireEvent.click(dialog.getByLabelText('Subir el texto 2'));
    fireEvent.change(dialog.getByLabelText('Añadir fotos'), { target: { files: [new File(['x'], 'IMG_0001.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(await dialog.findByLabelText('Pie de la foto 1'), { target: { value: 'El drago' } });
    fireEvent.change(dialog.getByLabelText('Enlace de la foto 1'), { target: { value: 'www.kiosco.es/drago' } });
    expect(upload.mock.calls[0][0].name).toMatch(/^web_\d+_\w+\.jpg$/);
    await waitFor(() => expect(dialog.getByText('Guardar sección')).toBeEnabled());
    fireEvent.click(dialog.getByText('Guardar sección'));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0]).toMatchObject({
      id: 1, icon: 'star', images: [{ name: 'subida.jpg', caption: 'El drago', link: 'https://www.kiosco.es/drago' }],
      lines: [{ text: 'Escríbenos', style: 'HIGHLIGHT', link: 'mailto:ana@kiosco.es' }, { text: 'Brillantes', style: 'NORMAL', link: null }],
    });
  });

  test('muestra una sección oculta y cambia el orden con el teclado', async () => {
    fireEvent.click(screen.getByLabelText('Mostrar Helados'));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 2, visible: true })));
    fireEvent.keyDown(screen.getByLabelText(/^Mover Helados/), { key: 'ArrowUp' });
    await waitFor(() => expect(reorder).toHaveBeenCalledWith([2, 1]));
  });

  test('borrar pide confirmación y cancelar no borra', async () => {
    const remove = vi.spyOn(SiteRepository.prototype, 'deleteSection').mockResolvedValue();
    fireEvent.click(screen.getByLabelText('Borrar Imanes'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Borrar Imanes'));
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar sección' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith(1));
  });

  test('si falla el guardado, se conserva lo escrito', async () => {
    save.mockRejectedValueOnce({ response: { status: 400, data: 'Elige un icono' } });
    fireEvent.click(screen.getByText('Nueva sección'));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Título'), { target: { value: 'Llaveros' } });
    fireEvent.click(dialog.getByText('Guardar sección'));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Elige un icono');
    expect(dialog.getByLabelText('Título')).toHaveValue('Llaveros');
  });
});
