import { Command } from '@nestjs/cqrs';
import type { PictureAction } from '../../../domain/gallery.policy.js';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

export interface IPictureChange {
  readonly productId: number;
  /** Of the product the application read. */
  readonly contentVersion: string;
  readonly action: PictureAction;
  /** On the web or in the shop already. */
  readonly pictures: readonly string[];
  readonly isOldMainKept: boolean;
}

/** The pictures of a product and nothing else of it. On sale, customers see the change at once. */
export class ChangePicturesCommand extends Command<IRecordedChange> {
  constructor(
    readonly change: IPictureChange,
    readonly requester: IRequester,
  ) {
    super();
  }
}
