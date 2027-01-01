import { Command } from '@nestjs/cqrs';

/** Money arrived for a checkout that cannot become an order; staff were told to give it back. */
export class FailPaidCheckoutCommand extends Command<void> {
  constructor(
    readonly id: number,
    readonly payment: {
      readonly amountVnd: number;
      readonly externalReference: string;
      readonly reason: string;
    },
  ) {
    super();
  }
}
