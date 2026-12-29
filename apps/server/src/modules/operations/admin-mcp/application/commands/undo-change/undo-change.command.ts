import { Command } from '@nestjs/cqrs';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

/** Takes back a draft, an edit or an open proposal, if nothing changed it since. Only the person of the change may. */
export class UndoChangeCommand extends Command<IRecordedChange> {
  constructor(
    readonly changeId: number,
    readonly requester: IRequester,
  ) {
    super();
  }
}
