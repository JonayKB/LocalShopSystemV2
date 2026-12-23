import { api } from "../utils/api";
import Trade, { PaymentMethod } from "../models/Trade";
import Page from "../models/Page";
import { Sale } from "../utils/basket";

/** Sin respuesta en este tiempo se da por cortada: repetir el cobro no lo duplica. */
const SALE_TIMEOUT_MS = 20_000;

export type RefundRequest = {
  requestId: string;
  lines: { lineId: number; quantity: number }[];
  reason?: string;
  paymentMethod: PaymentMethod;
  /** false = el producto no vuelve a la venta: queda como merma. */
  restock: boolean;
  print: boolean;
};

class TradeRepository {
  /**
   * Cobra la venta. Si se repite con el mismo requestId, el servidor devuelve la que ya guardó
   * (replayed = true). expectedTotal: lo que ve quien cobra; si no coincide, responde 412.
   */
  async createTrade(sale: Sale, options: { print: boolean; paymentMethod: PaymentMethod; expectedTotal: number }) {
    const response = await api.post<Trade>("trade/sale", {
      requestId: sale.requestId,
      lines: sale.lines.map(l => ({
        ...(l.item ? { itemId: l.item.id } : l.free),
        quantity: l.quantity,
        discount: l.discount ?? undefined,
      })),
      discount: sale.discount ?? undefined,
      ...options,
    }, { timeout: SALE_TIMEOUT_MS });
    return response.data;
  }

  /** Devuelve parte de una venta: crea un documento aparte con importes negativos. */
  async refund(tradeId: number, refund: RefundRequest) {
    const response = await api.post<Trade>(`trade/${tradeId}/refund`, refund, { timeout: SALE_TIMEOUT_MS });
    return response.data;
  }

  /** Vuelve a imprimir el ticket, marcado como duplicado. */
  async reprint(tradeId: number) {
    await api.post(`trade/${tradeId}/print`);
  }

  /** Buscador. q: número de ticket, código de barras o nombre de producto. */
  async search(filters: { q?: string; from?: string; to?: string }, page: number, size: number) {
    const response = await api.get<Page<Trade>>("trade/search", {
      params: { q: filters.q || undefined, from: filters.from || undefined, to: filters.to || undefined, page, size },
    });
    return response.data;
  }

  /**
   * Anula una venta (no la borra): conserva el registro, la marca como
   * anulada y el servidor devuelve el stock.
   */
  async cancelTrade(tradeId: number, reason: string, token: string | null) {
    if (!token || !tradeId) {
      return;
    }
    const response = await api.post<Trade>(`trade/${tradeId}/cancel`, null, {
      params: reason.trim() ? { reason: reason.trim() } : undefined,
    });
    return response.data;
  }

  /**
   * Imprime en la impresora de tickets el resumen de hoy: todos los productos
   * ('products') o agrupados por categoría ('categories').
   */
  async printDaily(mode: 'products' | 'categories', token: string | null) {
    if (!token) {
      return;
    }
    await api.post('trade/print-daily', null, { params: { mode } });
  }
}

export default TradeRepository;
