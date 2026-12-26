import { Query } from '@nestjs/cqrs';
import type { IDeliveryAddress } from '@mu/domain';
import type { IShippingQuote } from '../../../../../shipping/index.js';
import type { ICartItem } from '../../../../domain/cart/cart.js';

export interface IDeliveryOffer extends Pick<IShippingQuote, 'feeVnd' | 'carrier' | 'options' | 'source'> {
  /** How many the customer will receive. */
  readonly parcels: number;
}

export class QuoteDeliveryQuery extends Query<IDeliveryOffer> {
  constructor(
    readonly items: readonly ICartItem[],
    readonly address: IDeliveryAddress,
  ) {
    super();
  }
}
