import { Command } from '@nestjs/cqrs';

export interface IFulfillment {
  readonly expectedVersion: number;
  /** The transfer at the bank, or the paper of what was handed over, in capitals. */
  readonly externalReference: string;
  readonly details: string;
  /** An admin saw that the money left; needed when money goes back. */
  readonly isMoneyVerified: boolean;
  /** An admin saw that the customer got the goods or the repair; needed for those. */
  readonly isHandoverVerified: boolean;
}

/** The shop did what the customer accepted. The same reference again changes nothing. */
export class FulfillOfferCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly adminUserId: number,
    readonly fulfillment: IFulfillment,
  ) {
    super();
  }
}
