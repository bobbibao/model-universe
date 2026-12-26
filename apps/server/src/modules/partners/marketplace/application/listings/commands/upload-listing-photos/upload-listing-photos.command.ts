import { Command } from '@nestjs/cqrs';
import type { IListingPhoto } from '../../../../domain/listings/listing-photo.js';

export interface IUploadedPicture {
  readonly bytes: Uint8Array;
  readonly originalName: string;
}

/** A seller uploads pictures of their goods and agrees that everybody may see them. */
export class UploadListingPhotosCommand extends Command<readonly IListingPhoto[]> {
  constructor(
    readonly sellerUserId: number,
    readonly pictures: readonly IUploadedPicture[],
  ) {
    super();
  }
}
