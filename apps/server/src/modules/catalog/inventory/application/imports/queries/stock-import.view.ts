import type { IStockImport, IStockImportLine } from '../../../domain/imports/stock-import.js';

export interface IStockImportView extends Omit<IStockImport, 'items' | 'supplierId'> {
  readonly supplier: { readonly id: number; readonly name: string; readonly contactPhone: string | null };
  readonly createdByName: string | null;
  readonly items: readonly (IStockImportLine & {
    readonly name: string;
    readonly sku: string;
    readonly imageUrl: string;
  })[];
}
