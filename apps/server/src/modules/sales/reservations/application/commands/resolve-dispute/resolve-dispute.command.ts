import { Command } from '@nestjs/cqrs';

/** The dispute ended with a recorded decision. */
export class ResolveDisputeCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly staffUserId: number,
    readonly legalReference: string,
    readonly reason: string,
  ) {
    super();
  }
}
