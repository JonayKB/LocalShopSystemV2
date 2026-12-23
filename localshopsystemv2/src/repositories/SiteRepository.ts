import { api } from "../utils/api";
import { BaseInfoRepository } from "../utils/BaseInfoRepository";
import { SiteHeader, SitePage, SiteSection } from "../models/Site";

class SiteRepository {
  /** Lo que ven los visitantes. Con fetch y sin token, como las noticias. */
  static async getPublic(): Promise<SitePage> {
    const response = await fetch(BaseInfoRepository.BASE_URL + "site/public", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  }

  /** Todo, también las secciones ocultas. */
  async getAll(): Promise<SitePage> {
    return (await api.get<SitePage>("site/")).data;
  }

  async saveHeader(header: SiteHeader): Promise<SiteHeader> {
    return (await api.put<SiteHeader>("site/header", header)).data;
  }

  /** Crea (sin id) o edita una sección. */
  async saveSection(section: SiteSection): Promise<SiteSection> {
    return (await api.post<SiteSection>("site/sections", section)).data;
  }

  /** Guarda el orden: ids de todas las secciones, de la primera a la última. */
  async reorder(ids: number[]): Promise<SiteSection[]> {
    return (await api.put<SiteSection[]>("site/sections/order", ids)).data;
  }

  async deleteSection(id: number): Promise<void> {
    await api.delete(`site/sections/${id}`);
  }
}
export default SiteRepository;
