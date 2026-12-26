import { Command } from '@nestjs/cqrs';
import type { ItemType } from '../../../../domain/condition-cases/condition-case.policy.js';
import type { TradeInService } from '../../../../domain/shared/trade-in-asset.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

/** What an admin decided the unit is; what they leave out stays as the customer said. */
export interface IApprovedCase {
  readonly itemTypeKey?: ItemType | undefined;
  readonly conditionNodeIds?: readonly number[] | undefined;
  readonly modelFamilyId?: number | undefined;
  /** The product a new combination of conditions takes its picture and SKU from. */
  readonly baseProductId?: number | undefined;
  /** S for a new combination; an existing product keeps its own. */
  readonly salePriceVnd?: number | undefined;
}

export type CaseReview =
  | (IApprovedCase & { readonly action: 'approve'; readonly note: string })
  | { readonly action: 'request_evidence' | 'reject'; readonly note: string };

/** An admin decides which product of the shop the unit of a request is priced as. */
export class DecideConditionCaseCommand extends Command<void> {
  constructor(
    readonly service: TradeInService,
    readonly change: IRequestChange,
    readonly review: CaseReview,
  ) {
    super();
  }
}
