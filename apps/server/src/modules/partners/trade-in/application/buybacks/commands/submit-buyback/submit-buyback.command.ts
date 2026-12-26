import { Command } from '@nestjs/cqrs';
import type { IIssue } from '../../../../domain/buybacks/buyback-price.policy.js';
import type { ITradeInAsset } from '../../../../domain/shared/trade-in-asset.js';
import type { IUnitDescription } from '../../../condition-cases/services/condition-case.resolver.js';

export interface INewUnit extends IUnitDescription {
  readonly asset: ITradeInAsset;
  /** Photos and videos the customer uploaded. */
  readonly evidenceIds: readonly number[];
}

export interface IBuybackInput extends INewUnit {
  readonly declaredIssues: readonly IIssue[];
  readonly hasSeriousDamage: boolean;
  /** The product the customer wants instead of money. */
  readonly tradeProductId?: number | undefined;
}

/** A customer offers a unit to the shop; answers the id of the request. Safe to repeat with the same key. */
export class SubmitBuybackCommand extends Command<number> {
  constructor(
    readonly userId: number,
    readonly requestKey: string,
    readonly input: IBuybackInput,
  ) {
    super();
  }
}
