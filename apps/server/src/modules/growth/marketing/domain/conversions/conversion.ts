import { createHash } from 'node:crypto';
import type { AdPlatformName } from '../shared/capability.js';

/** An order as an ad platform may know it. */
export interface IPurchase {
  readonly orderId: number;
  readonly placedAt: Date;
  readonly totalVnd: number;
  /** The click on an ad that brought the customer. */
  readonly clickId: string | null;
  readonly clickIdType: string | null;
  /** `null` without consent to marketing: then only the click tells the platform whose purchase it was. */
  readonly buyer: { readonly email: string | null; readonly phone: string } | null;
  readonly lines: readonly { readonly productId: number; readonly quantity: number; readonly unitPriceVnd: number }[];
}

const CURRENCY = 'VND';
const VIETNAM_OFFSET_MS = 7 * 3_600_000;

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');
/** `0912 345 678` as `84912345678`, the form every platform compares. */
const internationalPhone = (phone: string): string => {
  const digits = phone.replaceAll(/\D/g, '');
  return digits.startsWith('0') ? `84${digits.slice(1)}` : digits;
};
const hashesOf = ({ buyer }: IPurchase) => ({
  email: buyer?.email ? sha256(buyer.email.trim().toLowerCase()) : null,
  phone: buyer?.phone ? sha256(internationalPhone(buyer.phone)) : null,
});
const clickOf = ({ clickId, clickIdType }: IPurchase, type: string): string | null =>
  clickIdType === type ? clickId : null;
const secondsOf = (at: Date): number => Math.floor(at.getTime() / 1000);

const metaEvent = (purchase: IPurchase): object | null => {
  const { orderId, placedAt, totalVnd, lines } = purchase;
  const { email, phone } = hashesOf(purchase);
  const click = clickOf(purchase, 'fbclid');
  if (!email && !phone && !click) return null;
  const time = secondsOf(placedAt);
  return {
    event_name: 'Purchase',
    event_time: time,
    event_id: String(orderId),
    action_source: 'website',
    user_data: {
      ...(click && { fbc: `fb.1.${time * 1000}.${click}` }),
      ...(email && { em: [email] }),
      ...(phone && { ph: [phone] }),
    },
    custom_data: {
      currency: CURRENCY,
      value: totalVnd,
      content_ids: lines.map(({ productId }) => String(productId)),
      content_type: 'product',
      num_items: lines.reduce((sum, { quantity }) => sum + quantity, 0),
    },
  };
};

const tiktokEvent = (purchase: IPurchase): object | null => {
  const { orderId, placedAt, totalVnd, lines } = purchase;
  const { email, phone } = hashesOf(purchase);
  const click = clickOf(purchase, 'ttclid');
  if (!email && !phone && !click) return null;
  return {
    event: 'CompletePayment',
    event_time: secondsOf(placedAt),
    event_id: String(orderId),
    user: { ...(click && { ttclid: click }), ...(email && { email }), ...(phone && { phone }) },
    properties: {
      currency: CURRENCY,
      value: totalVnd,
      content_type: 'product',
      contents: lines.map(({ productId, quantity, unitPriceVnd }) => ({
        ...{ content_id: String(productId), quantity, price: unitPriceVnd },
      })),
    },
  };
};

/** Google only takes purchases that came from a click on one of its ads. */
const googleEvent = (purchase: IPurchase): object | null => {
  const click = clickOf(purchase, 'gclid');
  if (!click) return null;
  const inVietnam = new Date(purchase.placedAt.getTime() + VIETNAM_OFFSET_MS).toISOString();
  return {
    gclid: click,
    conversionDateTime: `${inVietnam.slice(0, 19).replace('T', ' ')}+07:00`,
    conversionValue: purchase.totalVnd,
    currencyCode: CURRENCY,
    orderId: String(purchase.orderId),
  };
};

const EVENTS: Readonly<Record<AdPlatformName, (purchase: IPurchase) => object | null>> = {
  meta: metaEvent,
  google: googleEvent,
  tiktok: tiktokEvent,
};

/**
 * What the platform hears of a purchase; `null` when nothing in it tells whose it was. Its id is that of the order, the
 * same as in the browser, so that the platform counts a purchase once.
 */
export const conversionEvent = (platform: AdPlatformName, purchase: IPurchase): object | null =>
  EVENTS[platform](purchase);
