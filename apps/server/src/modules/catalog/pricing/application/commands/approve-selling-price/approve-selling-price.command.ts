import { Command } from '@nestjs/cqrs';

/** The shop offers to buy a model back only once its selling price S is approved. Safe to repeat. */
export class ApproveSellingPriceCommand extends Command<void> {
  constructor(
    readonly productId: number,
    readonly approvedByUserId: number,
  ) {
    super();
  }
}
