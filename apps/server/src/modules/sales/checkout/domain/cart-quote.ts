import type { IGivenGift } from '#common/domain/given-gift.js';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

const QUOTE_LIFETIME_MS = 30 * 60_000;

/** What the customer saw. An order with this quote is refused when any of it is different by then. */
export interface IQuoteContent {
  readonly customerUserId: number | null;
  readonly items: readonly { readonly productId: number; readonly quantity: number; readonly unitVnd: number }[];
  readonly gifts: readonly Pick<IGivenGift, 'giftId' | 'quantity'>[];
  readonly couponCode: string | null;
  readonly freeshipCode: string | null;
  readonly voucherDiscountVnd: number;
  readonly rankDiscountVnd: number;
  readonly ruleVersion: string;
  readonly policyVersion: number | null;
}

export interface ISignedQuote {
  readonly id: string;
  readonly expiresAt: Date;
}

const digestOf = (content: IQuoteContent): string => {
  const items = content.items
    .toSorted((a, b) => a.productId - b.productId)
    .map(({ productId, quantity, unitVnd }) => [productId, quantity, unitVnd]);
  const gifts = content.gifts.toSorted((a, b) => a.giftId - b.giftId).map(({ giftId, quantity }) => [giftId, quantity]);
  const { customerUserId, couponCode, freeshipCode, voucherDiscountVnd, rankDiscountVnd } = content;
  const benefits = [couponCode, freeshipCode, voucherDiscountVnd, rankDiscountVnd];
  return createHash('sha256')
    .update(JSON.stringify([customerUserId, items, benefits, content.ruleVersion, content.policyVersion, gifts]))
    .digest('base64url');
};

const signatureOf = (body: string, key: Buffer): string => createHmac('sha256', key).update(body).digest('base64url');

/** Nothing is stored: the id itself carries its end, the content and a signature. */
export const signQuote = (content: IQuoteContent, key: Buffer, now: Date): ISignedQuote => {
  const expiresAt = new Date(now.getTime() + QUOTE_LIFETIME_MS);
  const body = `${expiresAt.getTime()}.${digestOf(content)}`;
  return { id: `${body}.${signatureOf(body, key)}`, expiresAt };
};

/** Throws unless the shop gave this quote, it is still valid and `content` is what it showed. */
export const assertQuote = (id: string, content: IQuoteContent, key: Buffer, now: Date): void => {
  const [expiresAt = '', digest = '', signature = '', ...rest] = id.split('.');
  const expected = Buffer.from(signatureOf(`${expiresAt}.${digest}`, key));
  const given = Buffer.from(signature);
  if (rest.length > 0 || given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new InvalidRequestError('The quote is not valid.', { reason: 'QUOTE_INVALID' });
  if (Number(expiresAt) <= now.getTime())
    throw new ConflictError('The quote has expired. Review the cart and confirm again.', { reason: 'QUOTE_EXPIRED' });
  if (digest !== digestOf(content))
    throw new ConflictError('The price changed. Review and confirm the latest quote.', { reason: 'PRICE_CHANGED' });
};
