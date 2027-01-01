import { Command } from '@nestjs/cqrs';

export interface IReferralResult {
  readonly points: number;
}

/** A new customer enters the code of the member who brought them; both get their points, once. */
export class RedeemReferralCommand extends Command<IReferralResult> {
  constructor(
    readonly userId: number,
    readonly code: string,
    /** When the code was entered, which can be before it is handled. */
    readonly enteredAt = new Date(),
  ) {
    super();
  }
}
