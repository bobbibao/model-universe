import { Command } from '@nestjs/cqrs';

/** Staff give a running hold more days. */
export class ExtendHoldCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly staffUserId: number,
    readonly days: number,
    readonly reason: string,
  ) {
    super();
  }
}
