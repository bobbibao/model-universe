import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type { ITransferPhotoStore } from '../../application/ports/transfer-photo.store.interface.js';

/** Until the media module offers private photos, no refund can be confirmed by hand. */
@Injectable()
export class UnavailableTransferPhotoStore implements ITransferPhotoStore {
  attach(): Promise<never> {
    return Promise.reject(new UnavailableError('Photos of transfers cannot be stored yet.'));
  }
}
