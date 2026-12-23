import Item from "./Item";

export type TradeLine = {
  id: number;
  itemId: number | null;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxBase: number;
  taxAmount: number;
  lineTotal: number;
  /** Precio de la ficha al vender (unitPrice puede ser menor por precio por cantidad). */
  listPrice?: number | null;
  /** lineTotal = unitPrice * quantity - discount. */
  discount?: number;
  /** Unidades e importe de esta línea que ya se han devuelto. */
  refundedQuantity?: number;
  refundedTotal?: number;
};

export type PaymentMethod = 'CASH' | 'CARD';

export type VerifactuStatus = 'PENDING' | 'ACCEPTED' | 'ACCEPTED_WITH_ERRORS' | 'REJECTED';

type Trade = {
  id: number;
  items: Item[];
  date: string;
  /** Serie y número correlativo (null en ventas anteriores a Verifactu). */
  series?: string | null;
  number?: number | null;
  /** Número legible, p. ej. "T-000123". */
  invoiceNumber?: string | null;
  status?: 'ISSUED' | 'CANCELLED';
  /** Forma de pago. Las ventas antiguas son efectivo. */
  paymentMethod?: PaymentMethod;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  lines?: TradeLine[];
  totalBase?: number | null;
  totalTax?: number | null;
  total?: number | null;
  discountTotal?: number;
  /** Si es una devolución (importes negativos): la venta que se devuelve y el motivo. */
  refundOfId?: number | null;
  refundOfNumber?: string | null;
  refundReason?: string | null;
  /** Importe ya devuelto de esta venta. */
  refundedTotal?: number;
  /** El cobro se repitió y la venta ya estaba guardada. */
  replayed?: boolean;
  /** Estado de envío a la AEAT del último registro de la venta (null si VERI*FACTU está desactivado). */
  verifactuStatus?: VerifactuStatus | null;
  verifactuQrUrl?: string | null;
};
export default Trade;
