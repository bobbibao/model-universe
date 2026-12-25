import type { Order } from '@/features/orders/utils/order';
import { readConsent } from './consent';

type Send = (...values: readonly unknown[]) => void;
/** What the start codes of the platforms leave behind; nothing before a visitor agreed. */
interface ITagGlobals {
  readonly fbq?: Send;
  readonly gtag?: Send;
  readonly ttq?: { readonly track: Send; readonly page: Send };
}
/** Who takes the consent back is not told of any more, also while the tags are still on the page. */
const tags = (): ITagGlobals =>
  readConsent()?.marketing === true ? (globalThis as typeof globalThis & ITagGlobals) : {};

export interface ITrackedItem {
  readonly id: number;
  readonly name: string;
  readonly priceVnd: number;
  readonly quantity: number;
}

const EVENTS = {
  view: { meta: 'ViewContent', google: 'view_item', tiktok: 'ViewContent' },
  add: { meta: 'AddToCart', google: 'add_to_cart', tiktok: 'AddToCart' },
  purchase: { meta: 'Purchase', google: 'purchase', tiktok: 'CompletePayment' },
} as const;

const CURRENCY = 'VND';

interface ITrackedEvent {
  readonly kind: keyof typeof EVENTS;
  readonly items: readonly ITrackedItem[];
  readonly totalVnd: number;
  /** The same as the server uses for this event, so that a platform counts it once. */
  readonly eventId?: string;
}

const track = ({ kind, items, totalVnd, eventId }: ITrackedEvent): void => {
  const { fbq, gtag, ttq } = tags();
  const names = EVENTS[kind];
  const amount = { value: totalVnd, currency: CURRENCY };
  fbq?.(
    'track',
    names.meta,
    { ...amount, content_ids: items.map(({ id }) => String(id)), content_type: 'product' },
    ...(eventId === undefined ? [] : [{ eventID: eventId }]),
  );
  gtag?.('event', names.google, {
    ...amount,
    items: items.map(({ id, name, priceVnd, quantity }) => ({
      item_id: String(id),
      item_name: name,
      price: priceVnd,
      quantity,
    })),
    ...(eventId !== undefined && { transaction_id: eventId }),
  });
  ttq?.track(
    names.tiktok,
    {
      ...amount,
      contents: items.map(({ id, name, quantity }) => ({ content_id: String(id), content_name: name, quantity })),
      content_type: 'product',
    },
    ...(eventId === undefined ? [] : [{ event_id: eventId }]),
  );
};

export const trackPage = (path: string): void => {
  const { fbq, gtag, ttq } = tags();
  fbq?.('track', 'PageView');
  gtag?.('event', 'page_view', { page_path: path });
  ttq?.page();
};

export const trackView = (item: Omit<ITrackedItem, 'quantity'>): void => {
  track({ kind: 'view', items: [{ ...item, quantity: 1 }], totalVnd: item.priceVnd });
};

export const trackAdd = (item: ITrackedItem): void => {
  track({ kind: 'add', items: [item], totalVnd: item.priceVnd * item.quantity });
};

let googleAdsTarget: string | undefined;
export const setGoogleAdsTarget = (target: string | undefined): void => {
  googleAdsTarget = target;
};

const trackedKey = (orderId: number): string => `tracked-order-${String(orderId)}`;

/** Once for each order in this tab; loading the page again does not count it twice. */
export const trackPurchase = ({ id, totalVnd, items }: Pick<Order, 'id' | 'totalVnd' | 'items'>): void => {
  try {
    if (sessionStorage.getItem(trackedKey(id)) !== null) return;
    sessionStorage.setItem(trackedKey(id), '1');
  } catch {
    // The platforms know the order by its number.
  }
  const eventId = String(id);
  track({
    kind: 'purchase',
    items: items.map(({ productId, productName, unitPriceVnd, quantity }) => ({
      id: productId,
      name: productName,
      priceVnd: unitPriceVnd,
      quantity,
    })),
    totalVnd,
    eventId,
  });
  if (googleAdsTarget !== undefined)
    tags().gtag?.('event', 'conversion', {
      send_to: googleAdsTarget,
      value: totalVnd,
      currency: CURRENCY,
      transaction_id: eventId,
    });
};
