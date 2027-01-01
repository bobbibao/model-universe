import { Command } from '@nestjs/cqrs';
import type { IHoldRef } from '../../services/hold.changer.js';

/** Ends a hold that is no order yet. A customer who paid something only asks for it: staff decide. */
export class CancelHoldCommand extends Command<void> {
  constructor(
    readonly ref: IHoldRef,
    readonly actorUserId: number,
    readonly reason: string,
  ) {
    super();
  }
}
