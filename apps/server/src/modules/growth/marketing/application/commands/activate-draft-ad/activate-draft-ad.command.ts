import { Command } from '@nestjs/cqrs';

/** The admin starts the ad of a draft: from now on it costs money. */
export class ActivateDraftAdCommand extends Command<void> {
  constructor(readonly draftId: number) {
    super();
  }
}
