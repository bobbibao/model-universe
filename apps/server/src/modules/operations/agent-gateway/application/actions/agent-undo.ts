import type { IAgentDiscountUndo } from '../../../../catalog/pricing/index.js';
import type { IProductPlacement } from '../../../../catalog/products/index.js';
import type { AgentUndo as AgentMarketingUndo } from '../../../../growth/marketing/index.js';

interface IPlacementChange<TValue> {
  readonly sku: string;
  readonly from: TValue;
  readonly to: TValue;
}

/** How to take an action back; kept with its record. */
export type AgentUndo =
  | {
      readonly module: 'products';
      readonly column: 'inventoryStatus';
      readonly changes: readonly IPlacementChange<IProductPlacement['inventoryStatus']>[];
    }
  | {
      readonly module: 'products';
      readonly column: 'salesChannel';
      readonly changes: readonly IPlacementChange<IProductPlacement['salesChannel']>[];
    }
  | ({ readonly module: 'pricing' } & IAgentDiscountUndo)
  | { readonly module: 'loyalty'; readonly couponId: number }
  | { readonly module: 'tasks'; readonly taskId: number }
  | { readonly module: 'checklists'; readonly itemIds: readonly number[] }
  | { readonly module: 'marketing'; readonly undo: AgentMarketingUndo };
