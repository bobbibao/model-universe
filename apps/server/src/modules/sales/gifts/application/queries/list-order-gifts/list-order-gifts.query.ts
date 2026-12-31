import { Query } from '@nestjs/cqrs';
import type { IGift } from '../../../domain/gift.policy.js';

export interface IGiftView extends IGift {
  /** Those of `productIds` that still exist. */
  readonly products: readonly { readonly id: number; readonly name: string; readonly imageUrl: string }[];
}

export class ListOrderGiftsQuery extends Query<IGiftView[]> {}
