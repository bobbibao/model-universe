import { Query } from '@nestjs/cqrs';
import type { IPhotoText, IPoint } from '../../../../domain/media/photo-text.js';

/** Where a text that is not saved yet would go by itself. */
export class FindPhotoPlaceQuery extends Query<IPoint> {
  constructor(
    readonly productId: number,
    readonly photoUrl: string,
    readonly text: Pick<IPhotoText, 'text' | 'size'>,
  ) {
    super();
  }
}
