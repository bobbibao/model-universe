import { Command } from '@nestjs/cqrs';

export interface IHoldRequest {
  readonly productId: number;
  readonly quantity: number;
  /** Upper-case, without spaces around it; `null` without a voucher. */
  readonly couponCode: string | null;
}

/** The customer accepts the terms and the price. Answers with the id of the hold; nothing is held before a payment. */
export class CreateHoldCommand extends Command<number> {
  constructor(
    readonly customerUserId: number,
    readonly requestKey: string,
    readonly request: IHoldRequest,
    /** What the customer confirmed; the hold is refused when it costs something else by now. */
    readonly expectedTotalVnd: number,
  ) {
    super();
  }
}
