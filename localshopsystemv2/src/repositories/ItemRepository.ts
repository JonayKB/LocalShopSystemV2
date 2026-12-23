import { api } from "../utils/api";
import Page from "../models/Page";
import Item from "../models/Item";
import { Page as MovementPage, PriceChange, StockMovement } from "../models/Stock";

class ItemRepository {
  async getItemsByCategory(
    categoryId: number,
    page: number,
    size: number,
    sortBy: string,
    ascending: boolean,
    name: string,
    _token?: string | null
  ) {
    const response = await api.get<Page<Item>>(`items/${categoryId}/${page}/${size}`, {
      params: { sortBy, ascending, name },
    });
    return response.data;
  }

  async getItemById(itemId: string, _token?: string | null): Promise<Item> {
    const response = await api.get<Item>(`items/${itemId}`);
    return response.data;
  }

  /** Productos por nombre (para elegir uno). */
  async search(name: string, size = 8): Promise<Item[]> {
    const response = await api.get<Page<Item>>(`items/0/${size}`, { params: { name, sortBy: "name", ascending: true } });
    return response.data.content;
  }

  /** Botones rápidos de la pantalla de venta, en su orden. */
  async getQuick(): Promise<Item[]> {
    const response = await api.get<Item[]>("items/quick");
    return response.data;
  }

  /** Sustituye los botones rápidos por estos productos, en este orden. */
  async setQuick(ids: number[]): Promise<Item[]> {
    const response = await api.put<Item[]>("items/quick", ids);
    return response.data;
  }

  /** Alta o edición (si el código ya existe se edita conservando su historial). */
  async addItem(item: Item, _token?: string | null): Promise<Item> {
    const response = await api.post<Item>("items/", item);
    return response.data;
  }

  /** «Borra» el producto: deja de salir al vender. Conserva su historial. */
  async hide(itemId: number): Promise<void> {
    await api.delete(`items/${itemId}`);
  }

  /** Vuelve a poner a la venta un producto «borrado». */
  async restore(itemId: number): Promise<void> {
    await api.put(`items/${itemId}/restore`);
  }

  /** Historial de precios y costes, del más reciente al más antiguo. */
  async getPriceHistory(itemId: number, _token?: string | null): Promise<PriceChange[]> {
    const response = await api.get<PriceChange[]>(`items/${itemId}/price-history`);
    return response.data;
  }

  /** Movimientos de stock del producto, del más reciente al más antiguo. */
  async getStockMovements(itemId: number, page: number, _token?: string | null): Promise<MovementPage<StockMovement>> {
    const response = await api.get<MovementPage<StockMovement>>(`items/${itemId}/stock-movements`, {
      params: { page, size: 15 },
    });
    return response.data;
  }
}
export default ItemRepository;
