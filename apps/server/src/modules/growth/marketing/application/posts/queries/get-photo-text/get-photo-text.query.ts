import { Query } from '@nestjs/cqrs';
import type { IPhotoText } from '../../../../domain/posts/photo-text.js';

export interface IPhotoTextView extends IPhotoText {
  /** What the token of the price stands for now; empty without a price. */
  readonly priceText: string;
  readonly photos: readonly string[];
}

export class GetPhotoTextQuery extends Query<IPhotoTextView> {
  constructor(readonly productId: number) {
    super();
  }
}
