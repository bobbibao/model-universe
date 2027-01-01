import type { IPageTextsProps } from '@/i18n/page-texts';

/** The texts that the list of the orders needs. */
export const ORDER_TEXTS: IPageTextsProps['namespaces'] = [
  ...(['calendar', 'cancellation', 'catalog', 'checkout', 'checkoutPayment', 'fulfillment'] as const),
  ...(['meeting', 'product', 'purchases', 'refundRequest', 'refusals', 'requests', 'returns'] as const),
  ...(['reviewForm', 'reviewRewards', 'supportResolution', 'tiers', 'unboxing'] as const),
];
