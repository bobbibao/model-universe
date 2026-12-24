import { Command } from '@nestjs/cqrs';
import type { SupportOutcome } from '../../../domain/return.entity.js';

export type SupportOffer = { readonly details: string } & (
  | { readonly outcome: 'repair' }
  | { readonly outcome: 'parts' | 'exchange'; readonly productId: number; readonly quantity: number }
  | { readonly outcome: Exclude<SupportOutcome, 'repair' | 'parts' | 'exchange'>; readonly refundVnd: number }
);

/** The shop proposes how to settle a return. A new offer takes the place of one the customer did not accept. */
export class OfferSupportCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly adminUserId: number,
    /** The version of the offer the admin saw. */
    readonly expectedVersion: number,
    readonly offer: SupportOffer,
  ) {
    super();
  }
}
