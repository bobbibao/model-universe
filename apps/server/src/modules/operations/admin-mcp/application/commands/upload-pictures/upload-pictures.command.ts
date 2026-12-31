import { Command } from '@nestjs/cqrs';
import type { IStoredPicture } from '../../ports/picture-importer.interface.js';
import type { IRequester } from '../../services/change.recorder.js';

/** Keeps pictures a person attached in an application, for a product. The same picture again is the same address. */
export class UploadPicturesCommand extends Command<IStoredPicture[]> {
  constructor(
    /** Links to the files that work for a short time and for anybody: never write one down. */
    readonly links: readonly string[],
    readonly by: IRequester['by'],
  ) {
    super();
  }
}
