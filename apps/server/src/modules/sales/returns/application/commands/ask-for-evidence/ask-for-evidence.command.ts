import { Command } from '@nestjs/cqrs';

/** What the customer sent does not show enough; the customer has some hours to send more. */
export class AskForEvidenceCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly adminUserId: number,
    /** What the shop wants to see; the customer reads it. */
    readonly note: string,
  ) {
    super();
  }
}
