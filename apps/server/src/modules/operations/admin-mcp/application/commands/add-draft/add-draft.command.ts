import { Command } from '@nestjs/cqrs';
import type { INewDraft } from '../../../../../catalog/products/index.js';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

export interface IDraftRequest extends Omit<INewDraft, 'sheet'> {
  readonly sheet: Omit<INewDraft['sheet'], 'imageUrl' | 'images' | 'receivedAt'>;
  /** The main one first; on the web or in the shop already. */
  readonly pictures: readonly [string, ...string[]];
}

/** A new product no customer sees until an admin publishes it. */
export class AddDraftCommand extends Command<IRecordedChange> {
  constructor(
    readonly draft: IDraftRequest,
    readonly requester: IRequester,
  ) {
    super();
  }
}
