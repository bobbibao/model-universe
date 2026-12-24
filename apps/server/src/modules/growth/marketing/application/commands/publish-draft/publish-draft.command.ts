import { Command } from '@nestjs/cqrs';

/**
 * Posts a draft on Facebook, or creates its ad, paused, with its budget reserved. Does nothing for a draft that was sent
 * before, so a repeated request never posts twice.
 */
export class PublishDraftCommand extends Command<void> {
  constructor(readonly draftId: number) {
    super();
  }
}
