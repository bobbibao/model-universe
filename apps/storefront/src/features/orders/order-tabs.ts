export const ORDER_TABS = ['all', 'to_pay', 'to_ship', 'shipping', 'to_review', 'returns'] as const;
export type OrderTab = (typeof ORDER_TABS)[number];
