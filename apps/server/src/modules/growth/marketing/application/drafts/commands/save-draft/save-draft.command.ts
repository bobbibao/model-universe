import { Command } from '@nestjs/cqrs';
import type { IDraftContent } from '../../../../domain/drafts/marketing-draft.js';

/** An admin writes a post or an ad down; nothing is sent. Answers with the id of the draft. */
export class SaveDraftCommand extends Command<number> {
  constructor(
    readonly content: IDraftContent,
    readonly byUserId: number,
    /** Of the draft to change; a new one without it. */
    readonly draftId?: number,
  ) {
    super();
  }
}
