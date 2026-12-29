import type { InventoryStatus } from './types/product';

// Enough for the whole catalogue on one screen.
export const MAX_PRODUCT_BULK = 500;
export const INVENTORY_STATUS_VALUES: InventoryStatus[] = ['available', 'quarantine', 'donation_pending', 'recycle'];
export type ProductBulkChanges = {
  condition?: string;
  conditionNodeIds?: number[];
  isFeatured?: boolean;
  // true: off sale (hidden from the storefront); false: on sale again.
  isArchived?: boolean;
  inventoryStatus?: InventoryStatus;
  serviceReferenceEnabled?: boolean;
};
export type ProductBulkIssue = {
  id: number;
  reason: 'retired' | 'uniqueIdentity' | 'photos' | 'missingAccessories' | 'defects';
};
export type ProductBulkResponse = { ok: true; result: ProductBulkResult } | { ok: false; issues?: ProductBulkIssue[] };
export type ProductBulkItem = { id: number; expectedUpdatedAt: string };
export type ProductBulkRequest = { requestKey: string; items: ProductBulkItem[]; changes: ProductBulkChanges };
export type ProductBulkResult = { selectedCount: number; updatedCount: number };
