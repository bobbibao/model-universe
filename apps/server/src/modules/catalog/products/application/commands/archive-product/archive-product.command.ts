import { Command } from '@nestjs/cqrs';

/** Takes it off sale for good or until an admin edits it. Safe to repeat. */
export class ArchiveProductCommand extends Command<void> {
  constructor(
    readonly productId: number,
    readonly archivedByUserId: number,
  ) {
    super();
  }
}
