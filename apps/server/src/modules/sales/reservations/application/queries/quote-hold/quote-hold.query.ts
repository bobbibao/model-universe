import { Query } from '@nestjs/cqrs';
import type { IHoldRequest } from '../../commands/create-hold/create-hold.command.js';
import type { IHoldOffer } from '../../services/hold.offers.js';

export interface IHoldQuote {
  /** Otherwise the goods can still be ordered right away. */
  readonly canBeHeld: boolean;
  readonly totalVnd: number;
  readonly merchandiseVnd: number;
  readonly discountVnd: number;
  /** Why the voucher does not fit; a hold with it is refused. */
  readonly voucherRefusal: IHoldOffer['benefits']['voucherRefusal'];
  readonly minimumInitialVnd: number;
  readonly ruleVersion: string;
  readonly terms: string;
  /** The days each larger deposit buys. */
  readonly days: readonly number[];
}

/** What holding these goods costs now, with the terms the customer has to accept. */
export class QuoteHoldQuery extends Query<IHoldQuote> {
  constructor(
    readonly customerUserId: number,
    readonly request: IHoldRequest,
  ) {
    super();
  }
}
