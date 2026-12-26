import { Command } from '@nestjs/cqrs';
import type { IFinalOffer } from '../../../../domain/buybacks/buyback.entity.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

export interface IFinalOfferInput extends Omit<IFinalOffer, 'isPriceApprovedNow' | 'tradeItem'> {
  /** New recordings of the inspection; at least one must exist. */
  readonly inspectionEvidenceIds: readonly number[];
}

/** The price after the inspection. A new one takes the place of an offer the customer has not accepted. */
export class OfferFinalPriceCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly input: IFinalOfferInput,
  ) {
    super();
  }
}
