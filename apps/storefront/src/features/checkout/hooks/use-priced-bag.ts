'use client';

import type { SavedAddress } from '@/features/account/utils/address';
import type { IBagItem } from '@/features/bag/utils/bag';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useAsked } from './use-asked';

export interface IChosenCodes {
  /** `undefined` leaves the choice to the shop: the code that saves the most. */
  readonly coupon?: string | null;
  readonly freeship?: string | null;
  /** Codes the customer typed; they are compared with those of the wallet. */
  readonly typed: readonly string[];
}

interface IPricedBagRequest {
  readonly items: readonly IBagItem[];
  /** `null` for a guest, who has no codes. */
  readonly customerId: number | null;
  /** Where a carrier brings the goods; `null` when none does. */
  readonly delivery: SavedAddress['delivery'];
  readonly codes: IChosenCodes;
  readonly isReady: boolean;
}

/** What the bag costs now, with the fee of the delivery and the vouchers. Every amount is the server's. */
export const usePricedBag = ({ items, customerId, delivery, codes, isReady }: IPricedBagRequest) => {
  const hasItems = isReady && items.length > 0;

  const offer = useAsked(hasItems && delivery ? { items: [...items], address: delivery } : null, (body) =>
    answerOf(visitorApi().POST('/api/v1/cart/delivery', { body })),
  );
  const shippingFeeVnd = offer.answer?.feeVnd ?? 0;

  const vouchers = useAsked(
    hasItems && customerId !== null
      ? { customerId, body: { items: [...items], codes: [...codes.typed], shippingFeeVnd } }
      : null,
    ({ body }) => answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body })),
  );
  // A chosen code that stopped fitting, for example after goods left the bag, gives way to the choice of the shop.
  const isRefused = (chosen: string): boolean =>
    vouchers.answer?.options.some(({ code, refusal }) => refusal !== null && code === chosen.toUpperCase()) ?? false;
  const codeOf = (chosen: string | null | undefined, best: string | null | undefined): string | null =>
    chosen === undefined || (chosen !== null && isRefused(chosen)) ? (best ?? null) : chosen;
  const couponCode = codeOf(codes.coupon, vouchers.answer?.bestCode);
  const freeshipCode = codeOf(codes.freeship, vouchers.answer?.bestFreeshipCode);

  const quote = useAsked(
    hasItems
      ? {
          customerId,
          body: {
            items: [...items],
            couponCode: customerId === null ? null : couponCode,
            freeshipCode: customerId === null || !delivery ? null : freeshipCode,
            shippingFeeVnd,
            isCourierDelivery: delivery !== null,
          },
        }
      : null,
    ({ body }) => answerOf(visitorApi().POST('/api/v1/cart/quote', { body })),
  );

  const isAsking = offer.isAsking || vouchers.isAsking || quote.isAsking;

  return {
    /** `undefined` while the fee for the address is not known. */
    offer: offer.isAsking || offer.error !== undefined ? undefined : offer.answer,
    isFeeAsked: offer.isAsking,
    shippingFeeVnd,
    vouchers: vouchers.answer,
    couponCode,
    freeshipCode: delivery ? freeshipCode : null,
    quote: quote.answer,
    isAsking,
    offerError: offer.isAsking ? undefined : offer.error,
    // Until the vouchers are known, the price was asked with a code of the bag before.
    quoteError: isAsking ? undefined : quote.error,
    askAgain: (): void => {
      if (offer.error !== undefined) offer.askAgain();
      vouchers.askAgain();
      quote.askAgain();
    },
  };
};

export type PricedBag = ReturnType<typeof usePricedBag>;
