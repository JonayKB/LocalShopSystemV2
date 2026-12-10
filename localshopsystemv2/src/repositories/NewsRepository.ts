import { api } from "../utils/api";
import { BaseInfoRepository } from "../utils/BaseInfoRepository";
import News from "../models/News";

class NewsRepository {
  /**
   * Noticias publicadas para la web pública. Va con fetch y sin token: la web de clientes
   * no debe depender de la sesión del panel (ni redirigir al login si caduca).
   */
  static async getPublished(): Promise<News[]> {
    const response = await fetch(BaseInfoRepository.BASE_URL + "news/public", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  }

  async getAll(): Promise<News[]> {
    const response = await api.get<News[]>("news/");
    return response.data;
  }

  async save(news: News): Promise<News> {
    const response = await api.post<News>("news/", news);
    return response.data;
  }

  /** Guarda el orden: ids de todas las noticias, de la primera a la última. */
  async reorder(ids: number[]): Promise<News[]> {
    const response = await api.put<News[]>("news/order", ids);
    return response.data;
  }

  async delete(id: number): Promise<void> {
    await api.delete(`news/${id}`);
  }
}
export default NewsRepository;
