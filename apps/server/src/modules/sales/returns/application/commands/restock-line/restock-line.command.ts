import { Command } from '@nestjs/cqrs';

/** Received goods in a condition to be sold go back on the shelf. */
export class RestockLineCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly actorUserId: number,
    readonly lineId: number,
  ) {
    super();
  }
}
