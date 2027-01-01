import { bodyOf, publicShopApi } from '@/lib/api/shop-api';
import type { Promotions } from './promotions';

/** The vouchers, prizes and missions everybody sees. */
export const getPromotions = async (): Promise<Promotions> =>
  bodyOf(await publicShopApi().GET('/api/v1/promotions/hub'));
