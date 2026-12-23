/**
 * Precio por cantidad. UNIT: desde minQuantity unidades, todas a price cada una.
 * PACK: cada minQuantity unidades cuestan price en total ("3 por 10 €").
 */
export type PriceTier = { minQuantity: number; kind: 'UNIT' | 'PACK'; price: number };

type Item = {
  id: number;
  name: string;
  price: number;
  categoryId: number;
  image: string;
  stock:number;
  bareMinimun:number;
  net:number;
  ignoreStock:boolean;
  /** Al editar: stock que mostraba el formulario al abrirse (solo se aplica la diferencia). */
  originalStock?: number;
  priceTiers?: PriceTier[];
  /** Al editar: motivo del cambio de stock. */
  stockNote?: string;
  /** «Borrado» en Productos: no sale al vender, pero conserva su historial y se puede recuperar. */
  hidden?: boolean;
};
export default Item;
