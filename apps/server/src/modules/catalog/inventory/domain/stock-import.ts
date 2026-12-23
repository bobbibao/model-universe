export interface IStockImportLine {
  readonly productId: number;
  readonly quantity: number;
  /** For one unit. */
  readonly importPriceVnd: number;
}

/** Goods of one supplier that came in together. */
export interface IStockImport {
  readonly id: number;
  readonly supplierId: number;
  readonly createdByUserId: number;
  readonly note: string | null;
  readonly totalCostVnd: number;
  readonly createdAt: Date;
  readonly items: readonly IStockImportLine[];
}

export const totalCostVnd = (lines: readonly IStockImportLine[]): number =>
  lines.reduce((sum, { quantity, importPriceVnd }) => sum + quantity * importPriceVnd, 0);
