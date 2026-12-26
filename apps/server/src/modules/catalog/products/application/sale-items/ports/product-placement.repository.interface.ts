import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { InventoryStatus } from '../../../domain/products/product-sheet.js';

export type SalesChannel = 'web' | 'outlet';

/** Whether a product may be sold, and where. */
export interface IProductPlacement {
  readonly id: number;
  readonly sku: string;
  /** The seller of a listing; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly isArchived: boolean;
  readonly inventoryStatus: InventoryStatus;
  readonly salesChannel: SalesChannel;
}

export interface IProductPlacementRepository {
  /** By id, unknown ones left out. Nobody else changes them until the transaction ends. */
  lockBySku(skus: readonly string[], transaction: ITransaction): Promise<IProductPlacement[]>;
  save({ id, inventoryStatus, salesChannel }: IProductPlacement, transaction: ITransaction): Promise<void>;
}

export const PRODUCT_PLACEMENT_REPOSITORY = Symbol('PRODUCT_PLACEMENT_REPOSITORY');
