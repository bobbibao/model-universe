import { Command } from '@nestjs/cqrs';

/** The customer sends what the shop asked for. */
export class AddEvidenceCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly customerUserId: number,
    readonly evidenceIds: readonly number[],
    readonly note: string | null,
  ) {
    super();
  }
}
