/**
 * Avisos y confirmaciones propios, en lugar de alert() y confirm() del navegador.
 * Se piden desde cualquier sitio y los pinta <DialogHost />, montado en el marco del panel.
 */
export type DialogTone = 'info' | 'success' | 'error' | 'danger';

export type DialogRequest = {
  id: number;
  title: string;
  message?: string;
  tone: DialogTone;
  confirmLabel: string;
  /** Sin él solo hay un botón: es un aviso, no una pregunta. */
  cancelLabel?: string;
  resolve: (accepted: boolean) => void;
};

let queue: readonly DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const update = (next: readonly DialogRequest[]) => {
  queue = next;
  listeners.forEach(l => l());
};

const push = (d: Omit<DialogRequest, 'id' | 'resolve'>) =>
  new Promise<boolean>(resolve => update([...queue, { ...d, id: nextId++, resolve }]));

/** Aviso con un botón. Espera a que se cierre. */
export async function showAlert(title: string, options: { message?: string; tone?: DialogTone; confirmLabel?: string } = {}): Promise<void> {
  await push({ tone: 'info', confirmLabel: 'Entendido', ...options, title });
}

/** Pregunta antes de algo delicado (con tone: 'info', de algo que no lo es). true solo si se acepta. */
export function showConfirm(title: string, options: { message?: string; confirmLabel: string; cancelLabel?: string; tone?: DialogTone }): Promise<boolean> {
  return push({ tone: 'danger', cancelLabel: 'Cancelar', ...options, title });
}

export const dialogStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  /** Si se piden varios a la vez, salen de uno en uno. */
  current: (): DialogRequest | null => queue[0] ?? null,
  close(id: number, accepted: boolean) {
    const dialog = queue.find(d => d.id === id);
    if (!dialog) return;
    update(queue.filter(d => d.id !== id));
    dialog.resolve(accepted);
  },
  /** Al salir del panel: lo pendiente se da por cancelado. */
  clear() {
    const pending = queue;
    update([]);
    pending.forEach(d => d.resolve(false));
  },
};
