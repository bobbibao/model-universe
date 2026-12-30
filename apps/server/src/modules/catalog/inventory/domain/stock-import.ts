/** Where goods without a supplier are from. */
export const STOCK_SOURCES = [
  'purchase',
  'whole_kit',
  'broken_kit',
  'customer',
  'consignment',
  'printed',
  'other',
] as const;
export type StockSource = (typeof STOCK_SOURCES)[number];

export interface IStockImportLine {
  readonly productId: number;
  readonly quantity: number;
  /** For one unit. */
  readonly importPriceVnd: number;
  /** The shelf or box they were put in. */
  readonly location: string | null;
}

/** Goods that came in together, from one supplier or one other source. */
export interface IStockImport {
  readonly id: number;
  readonly supplierId: number | null;
  readonly source: StockSource | null;
  readonly createdByUserId: number;
  readonly note: string | null;
  readonly totalCostVnd: number;
  readonly createdAt: Date;
  readonly items: readonly IStockImportLine[];
}

export const totalCostVnd = (lines: readonly IStockImportLine[]): number =>
  lines.reduce((sum, { quantity, importPriceVnd }) => sum + quantity * importPriceVnd, 0);
