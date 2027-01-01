import { Command } from '@nestjs/cqrs';
import type { ICatchUp } from '../../../../domain/points/order-points.policy.js';

interface ICreditOptions {
  readonly catchUp?: ICatchUp;
  /** After a refund: only changes points the order already gave. */
  readonly isRecount?: boolean;
}

/**
 * Brings the points of an order in line with what the customer paid for its goods; the points it changed, `null` for no change. Safe to
 * repeat.
 */
export class CreditOrderPointsCommand extends Command<number | null> {
  constructor(
    readonly orderId: number,
    readonly options: ICreditOptions = {},
  ) {
    super();
  }
}
