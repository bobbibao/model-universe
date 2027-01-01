import type { AnswerOf } from '@/lib/api/api-answer';

export type NoticePage = AnswerOf<'/api/v1/notifications'>;
export type Notice = NoticePage['items'][number];

const NOTICE_TOPICS = [
  'order',
  'refund',
  'reservation',
  'buyback',
  'pawn',
  'partner',
  'voucher',
  'restock',
  'connection',
] as const;
type NoticeTopic = (typeof NOTICE_TOPICS)[number] | 'other';

/** `order_shipment_created` is about an order. */
export const topicOf = ({ kind }: Pick<Notice, 'kind'>): NoticeTopic =>
  NOTICE_TOPICS.find((topic) => kind.startsWith(`${topic}_`) || kind === topic) ?? 'other';

const refundPath = ({ purpose, targetId }: Readonly<Record<string, unknown>>): string | null => {
  if (typeof targetId !== 'number') return null;
  if (purpose === 'purchase_refund') return `/order-history?order=${String(targetId)}`;
  if (purpose === 'hold_refund') return `/reservations?hold=${String(targetId)}`;
  return String(purpose).startsWith('pawn_') ? `/services/pawn?yeucau=${String(targetId)}` : null;
};

/** Where the customer can act on a notice; `null` when there is nothing to open. */
export const pathOf = (notice: Notice): string | null => {
  const { kind, entityId, details } = notice;
  if (kind === 'loyalty_claim') return '/user-profile?section=membership';
  const id = String(entityId);
  switch (topicOf(notice)) {
    case 'order':
      return `/order-history?order=${id}`;
    case 'refund':
      return refundPath(details);
    case 'reservation':
      return `/reservations?hold=${id}`;
    case 'buyback':
      return `/services/sell?yeucau=${id}`;
    case 'pawn':
      return `/services/pawn?yeucau=${id}`;
    case 'partner':
      if (kind !== 'partner_listing_update') return '/services/partner';
      return typeof details.listingId === 'number'
        ? `/partner/inventory?tin=${String(details.listingId)}`
        : '/partner/inventory';
    case 'voucher':
      return '/cart';
    case 'restock':
      return `/shop/product/${id}`;
    case 'connection':
      return '/account/connections';
    case 'other':
      return null;
  }
};
