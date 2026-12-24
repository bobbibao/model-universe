/** What a customer can choose about. `service` is everything about money and contracts: it is always told. */
export const NOTICE_TOPICS = ['service', 'delivery', 'loyalty', 'voucher', 'restock'] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

const TOPIC_OF_KIND: Readonly<Record<string, NoticeTopic>> = {
  // The steps on the way. That a parcel arrived, failed or comes back starts deadlines, so it stays with `service`.
  order_shipped: 'delivery',
  order_shipment_created: 'delivery',
  order_shipment_picked_up: 'delivery',
  order_shipment_in_transit: 'delivery',
  order_shipment_out_for_delivery: 'delivery',
  loyalty_earned: 'loyalty',
  voucher_expiring: 'voucher',
  restock: 'restock',
};
/** A kind nobody listed cannot be switched off. */
export const topicOfNotice = (kind: string): NoticeTopic => TOPIC_OF_KIND[kind] ?? 'service';

export interface INoticeChoice {
  readonly hasEmail: boolean;
  readonly hasInbox: boolean;
  /** Opens the inbox, so it needs the notice there; it reaches only browsers the customer allowed. */
  readonly hasPush: boolean;
}
export const DEFAULT_CHOICE: INoticeChoice = { hasEmail: true, hasInbox: true, hasPush: true };

export const isRequired = (topic: NoticeTopic): boolean => topic === 'service';

/** What the shop does with a choice, whatever was asked or stored. */
export const settleChoice = (topic: NoticeTopic, choice: INoticeChoice): INoticeChoice => {
  const hasInbox = isRequired(topic) || choice.hasInbox;
  return { hasEmail: isRequired(topic) || choice.hasEmail, hasInbox, hasPush: hasInbox && choice.hasPush };
};
