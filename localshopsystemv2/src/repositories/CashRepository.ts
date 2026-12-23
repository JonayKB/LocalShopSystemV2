import { api } from "../utils/api";
import Page from "../models/Page";
import { CashSession, CashStatus, CloseRequest } from "../models/Cash";

class CashRepository {
  async current(): Promise<CashStatus> {
    return (await api.get<CashStatus>("cash/current")).data;
  }

  async open(openingFloat: number): Promise<CashSession> {
    return (await api.post<CashSession>("cash/open", { openingFloat })).data;
  }

  /** Entrada (IN) o retirada (OUT) de efectivo. */
  async move(type: 'IN' | 'OUT', amount: number, reason: string): Promise<CashSession> {
    return (await api.post<CashSession>("cash/movements", { type, amount, reason })).data;
  }

  async close(request: CloseRequest): Promise<CashSession> {
    return (await api.post<CashSession>("cash/close", request)).data;
  }

  async openDrawer(): Promise<void> {
    await api.post("cash/open-drawer");
  }

  async history(page: number, size = 10): Promise<Page<CashSession>> {
    return (await api.get<Page<CashSession>>("cash/sessions", { params: { page, size } })).data;
  }

  async print(id: number): Promise<void> {
    await api.post(`cash/sessions/${id}/print`);
  }
}
export default CashRepository;
