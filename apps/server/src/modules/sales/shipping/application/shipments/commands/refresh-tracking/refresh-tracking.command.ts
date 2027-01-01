import { Command } from '@nestjs/cqrs';

/** Asks the carriers where the parcels are, at most once a minute for each. */
export class RefreshTrackingCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    /** `null` for staff, who may refresh every order. */
    readonly customerUserId: number | null,
  ) {
    super();
  }
}
