import { Command } from '@nestjs/cqrs';
import type { ICatchUp } from '../../../domain/order-points.policy.js';

/**
 * Brings the points of an order in line with what the customer paid for its goods; the points it changed, `null` for no change. Safe to
 * repeat.
 */
export class CreditOrderPointsCommand extends Command<number | null> {
  constructor(
    readonly orderId: number,
    readonly catchUp: ICatchUp | null = null,
  ) {
    super();
  }
}
