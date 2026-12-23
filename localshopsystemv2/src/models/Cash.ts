export type CashMovement = {
  id: number;
  type: 'IN' | 'OUT';
  amount: number;
  reason: string;
  createdAt: string;
  createdBy: string | null;
};

/** Caja, de la apertura al cierre. Lo que sale (devoluciones, retiradas…) va en positivo. */
export type CashSession = {
  id: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  openedBy: string | null;
  openingFloat: number;
  closedAt: string | null;
  closedBy: string | null;
  salesCount: number;
  cashSales: number;
  cardSales: number;
  cashRefunds: number;
  cardRefunds: number;
  cashCancelled: number;
  cardCancelled: number;
  movementsIn: number;
  movementsOut: number;
  expectedCash: number;
  countedCash: number | null;
  /** Contado - esperado (negativo = falta dinero). */
  difference: number | null;
  expectedCard: number;
  countedCard: number | null;
  cardDifference: number | null;
  nextFloat: number | null;
  note: string | null;
  movements: CashMovement[];
};

export type CashStatus = { session: CashSession | null; suggestedFloat: number | null };

export type CloseRequest = {
  countedCash: number;
  countedCard?: number;
  nextFloat?: number;
  note?: string;
  print: boolean;
};
