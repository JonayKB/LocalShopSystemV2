import Item from '../models/Item';
import { Discount, LineInput } from './pricing';

/** Importe libre: algo que se cobra sin tener ficha de producto. */
export type FreeAmount = { description: string; unitPrice: number; categoryId: number | null };

/** Línea de la venta en curso: un producto o un importe libre. */
export type BasketLine = {
  key: string;
  item?: Item;
  free?: FreeAmount;
  quantity: number;
  discount?: Discount | null;
};

/**
 * Venta en curso. requestId identifica este cobro: se manda al servidor y no cambia hasta que la
 * venta queda guardada. Así, si se corta la conexión y se cobra otra vez, no se guarda dos veces.
 */
export type Sale = { requestId: string; lines: BasketLine[]; discount: Discount | null };

/** Más no es una venta de mostrador: es un código de barras escrito donde no toca. */
export const MAX_QUANTITY = 9999;

const STORAGE_KEY = 'kiosco.sale.v1';

export function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Sin HTTPS no hay randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export const emptySale = (): Sale => ({ requestId: newRequestId(), lines: [], discount: null });

export const lineName = (l: BasketLine): string => l.item?.name ?? l.free?.description ?? '';

export const lineInput = (l: BasketLine): LineInput => ({
  price: l.item?.price ?? l.free?.unitPrice ?? 0,
  tiers: l.item?.priceTiers,
  quantity: l.quantity,
  discount: l.discount,
});

const itemKey = (id: number) => `item:${id}`;

const withLine = (sale: Sale, key: string, change: (l: BasketLine) => BasketLine | null): Sale => ({
  ...sale,
  lines: sale.lines.flatMap(l => {
    if (l.key !== key) return [l];
    const next = change(l);
    return next ? [next] : [];
  }),
});

const clampQuantity = (n: number) => Math.min(Math.trunc(n), MAX_QUANTITY);

export function addItem(sale: Sale, item: Item, quantity = 1): Sale {
  const key = itemKey(item.id);
  if (sale.lines.some(l => l.key === key)) {
    // Se queda con los datos más recientes: el precio puede haber cambiado desde la primera unidad.
    return withLine(sale, key, l => ({ ...l, item, quantity: clampQuantity(l.quantity + quantity) }));
  }
  return { ...sale, lines: [...sale.lines, { key, item, quantity: clampQuantity(quantity) }] };
}

export function addFree(sale: Sale, free: FreeAmount): Sale {
  return { ...sale, lines: [...sale.lines, { key: `free:${newRequestId()}`, free, quantity: 1 }] };
}

/** 0 o menos quita la línea. */
export const setQuantity = (sale: Sale, key: string, quantity: number): Sale =>
  withLine(sale, key, l => (quantity >= 1 ? { ...l, quantity: clampQuantity(quantity) } : null));

export const setLineDiscount = (sale: Sale, key: string, discount: Discount | null): Sale =>
  withLine(sale, key, l => ({ ...l, discount }));

/** Datos de producto recién leídos del servidor (null = ya no existe: se quita de la venta). */
export function refreshItems(sale: Sale, fresh: Map<number, Item | null>): Sale {
  return {
    ...sale,
    lines: sale.lines.flatMap(l => {
      if (!l.item || !fresh.has(l.item.id)) return [l];
      const item = fresh.get(l.item.id);
      return item ? [{ ...l, item }] : [];
    }),
  };
}

// ---------------------------------------------------------------- guardar entre recargas

export function saveSale(sale: Sale): void {
  try {
    if (sale.lines.length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sale));
    }
  } catch {
    /* almacenamiento lleno o bloqueado: la venta sigue en memoria */
  }
}

/** Venta que se estaba haciendo al cerrar o recargar. Lo que no se entienda se descarta. */
export function loadSale(): Sale {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (raw && typeof raw.requestId === 'string' && Array.isArray(raw.lines)) {
      const lines = raw.lines.filter(isLine);
      if (lines.length > 0) {
        return { requestId: raw.requestId, lines, discount: isDiscount(raw.discount) ? raw.discount : null };
      }
    }
  } catch {
    /* dañado: se empieza de cero */
  }
  return emptySale();
}

const isDiscount = (d: unknown): d is Discount => {
  const v = d as Discount | null;
  return !!v && (v.type === 'PERCENT' || v.type === 'AMOUNT') && typeof v.value === 'number' && v.value > 0;
};

const isLine = (l: unknown): l is BasketLine => {
  const v = l as BasketLine | null;
  if (!v || typeof v.key !== 'string' || !Number.isInteger(v.quantity) || v.quantity < 1) return false;
  if (v.discount != null && !isDiscount(v.discount)) return false;
  return v.item
    ? typeof v.item.id === 'number' && typeof v.item.name === 'string' && typeof v.item.price === 'number'
    : !!v.free && typeof v.free.description === 'string' && v.free.unitPrice > 0;
};
