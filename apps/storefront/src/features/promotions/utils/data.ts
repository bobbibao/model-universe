import { DEFAULT_FREE_SHIPPING, type IFreeShippingTier } from '@mu/domain';
import { cache } from 'react';
import { bodyOf, publicShopApi } from '@/lib/api/shop-api';
import type { Promotions } from './promotions';

/** The vouchers, prizes and missions everybody sees. */
export const getPromotions = async (): Promise<Promotions> =>
  bodyOf(await publicShopApi().GET('/api/v1/promotions/hub'));

/**
 * The codes for free shipping that everybody can use now. They are words beside the goods, so a page is never lost for
 * them: without an answer it names the code everybody starts with.
 */
export const getFreeShipping = cache(async (): Promise<readonly IFreeShippingTier[]> => {
  try {
    return bodyOf(await publicShopApi().GET('/api/v1/promotions/free-shipping'));
  } catch {
    return [DEFAULT_FREE_SHIPPING];
  }
});
