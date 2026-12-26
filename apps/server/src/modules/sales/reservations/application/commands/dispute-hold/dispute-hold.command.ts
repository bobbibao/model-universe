import { Command } from '@nestjs/cqrs';
import type { IHoldRef } from '../../services/hold.changer.js';

/** Somebody disagrees: nothing more is paid, delivered or refunded until it is resolved. */
export class DisputeHoldCommand extends Command<void> {
  constructor(
    readonly ref: IHoldRef,
    readonly actorUserId: number,
    readonly reason: string,
  ) {
    super();
  }
}
