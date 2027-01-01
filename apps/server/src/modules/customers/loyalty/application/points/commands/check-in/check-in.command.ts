import { Command } from '@nestjs/cqrs';

export interface ICheckInResult {
  /** Of the week, 1 to 7. */
  readonly day: number;
  readonly streak: number;
  readonly points: number;
  readonly couponCode: string | null;
}

/** Points for coming every day, once a day. */
export class CheckInCommand extends Command<ICheckInResult> {
  constructor(readonly userId: number) {
    super();
  }
}
