'use client';

import { DEFAULT_FREE_SHIPPING, type IFreeShippingTier } from '@mu/domain';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

interface IShopOffers {
  readonly freeShipping: readonly IFreeShippingTier[];
  readonly giftedIds: ReadonlySet<number>;
  readonly needFreeShipping: () => void;
  readonly needGift: (productId: number) => void;
}

const NO_OFFERS: IShopOffers = {
  freeShipping: [DEFAULT_FREE_SHIPPING],
  giftedIds: new Set(),
  needFreeShipping: () => undefined,
  needGift: () => undefined,
};

const ShopOffersContext = createContext<IShopOffers>(NO_OFFERS);

/** As many as the server answers at once. */
const MOST_IDS = 100;
/** The cards of a page come one after the other; they ask together. */
const WAIT_MS = 30;

/**
 * What the cards say beside the price. Both are asked for once, by whoever needs them first. A card is still right
 * without an answer: it then shows the code everybody starts with, and no gift.
 */
export const ShopOffersProvider = ({ children }: { readonly children: ReactNode }) => {
  const [freeShipping, setFreeShipping] = useState<readonly IFreeShippingTier[]>(NO_OFFERS.freeShipping);
  const [giftedIds, setGiftedIds] = useState<ReadonlySet<number>>(NO_OFFERS.giftedIds);
  const isAsked = useRef(false);
  const knownIds = useRef(new Set<number>());
  const waitingIds = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const offers = useMemo((): IShopOffers => {
    const askGifts = async (): Promise<void> => {
      const ids = waitingIds.current.splice(0, MOST_IDS);
      if (waitingIds.current.length > 0) void askGifts();
      const query = { ids: ids.join(',') };
      const answer = await answerOf(visitorApi().GET('/api/v1/gifts/products', { params: { query } })).catch(
        () => undefined,
      );
      if (answer && answer.productIds.length > 0) setGiftedIds((known) => new Set([...known, ...answer.productIds]));
    };
    return {
      freeShipping,
      giftedIds,
      needFreeShipping: () => {
        if (isAsked.current) return;
        isAsked.current = true;
        void answerOf(visitorApi().GET('/api/v1/promotions/free-shipping'))
          .then(setFreeShipping)
          .catch(() => undefined);
      },
      needGift: (productId) => {
        if (knownIds.current.has(productId)) return;
        knownIds.current.add(productId);
        waitingIds.current.push(productId);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void askGifts(), WAIT_MS);
      },
    };
  }, [freeShipping, giftedIds]);

  return <ShopOffersContext value={offers}>{children}</ShopOffersContext>;
};

/** The codes for free shipping that everybody can use now; none after the shop stopped them all. */
export const useFreeShipping = (): readonly IFreeShippingTier[] => {
  const { freeShipping, needFreeShipping } = useContext(ShopOffersContext);
  useEffect(() => {
    needFreeShipping();
  }, [needFreeShipping]);
  return freeShipping;
};

/** Whether who buys this product alone gets a gift with it. */
export const useHasGift = (productId: number): boolean => {
  const { giftedIds, needGift } = useContext(ShopOffersContext);
  useEffect(() => {
    needGift(productId);
  }, [needGift, productId]);
  return giftedIds.has(productId);
};
