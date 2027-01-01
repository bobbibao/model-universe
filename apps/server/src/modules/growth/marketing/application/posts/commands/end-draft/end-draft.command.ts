import { Command } from '@nestjs/cqrs';

/** An admin ends what became of a draft. A post that is only planned is deleted; one that is up stays. */
export class EndDraftCommand extends Command<void> {
  constructor(
    readonly draftId: number,
    readonly byUserId: number,
  ) {
    super();
  }
}
