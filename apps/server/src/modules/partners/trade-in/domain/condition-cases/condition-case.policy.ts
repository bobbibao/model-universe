export const ITEM_TYPES = ['new', 'preowned'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** The unit a request is priced as. Stored with the request, so later changes of the catalog never change its price. */
export interface IConditionCase {
  readonly modelFamilyId: number | null;
  readonly itemTypeKey: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly labels: readonly string[];
  /** Free text for a condition nobody defined yet; an admin decides about it. */
  readonly otherCondition: string;
  readonly productId: number | null;
  /** S of the matching product. */
  readonly salePriceVnd: number | null;
  /** When S was approved; `null`: no price of this case may be offered. */
  readonly approvedAt: string | null;
  readonly capturedAt: string;
}

export type ConditionCaseStatus = 'pending' | 'resolved' | 'needs_evidence' | 'rejected';
