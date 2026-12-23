/** Lo que escribe el usuario ("12,5", "12.50") en céntimos. null si está vacío o no es un importe. */
export const parseCents = (text: string): number | null => {
  const t = text.trim().replace(',', '.');
  return /^\d+(\.\d{0,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : null;
};

/** Billetes y monedas, en céntimos. */
export const DENOMINATIONS = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** Total de un recuento: denominación -> unidades. */
export const countCents = (units: Record<number, number>): number =>
  Object.entries(units).reduce((n, [cents, count]) => n + Number(cents) * (count || 0), 0);

export const denominationLabel = (cents: number): string => (cents >= 100 ? `${cents / 100} €` : `${cents} cént.`);
