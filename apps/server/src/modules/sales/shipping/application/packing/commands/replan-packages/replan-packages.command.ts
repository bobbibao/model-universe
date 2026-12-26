import { Command } from '@nestjs/cqrs';

export interface IPlanChoice {
  /** The version staff looked at. */
  readonly expectedVersion: number;
  /** The place in the alternatives of that version; `null` computes a new plan with the sizes and prices of today. */
  readonly alternative: number | null;
  readonly note: string | null;
}

/** Packs the order another way. What the customer pays for the delivery stays. */
export class ReplanPackagesCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly choice: IPlanChoice,
    readonly staffUserId: number,
  ) {
    super();
  }
}
