import { useTranslations } from 'next-intl';
import type { CartQuote, ICheckoutDraft } from '../utils/checkout';

/** The bag and what is filled in so far, written out for the chat with the shop. Empty fields are left out. */
export const useOrderMessage = (quote: CartQuote | undefined, draft: ICheckoutDraft | undefined): string | null => {
  const t = useTranslations('checkout.message');
  const tFulfillment = useTranslations('fulfillment');
  const goods = (quote?.lines ?? []).flatMap(({ product, quantity, status }) =>
    product ? { name: product.name, quantity, isAvailable: status === 'OK' } : [],
  );
  if (!quote || goods.length === 0) return null;

  const { contact, address, method, visit, note } = draft ?? {};
  const { street, communeName, districtName, provinceName } = address ?? {};
  const isMeeting = method === 'DIRECT_MEETING';
  const day = visit?.date.split('-').reverse().join('/');
  const codes = [quote.couponCode, quote.freeshipCode].filter(Boolean).join(', ');
  const facts = [
    ['codes', codes],
    ['recipient', contact?.recipientName],
    ['phone', contact?.phone],
    ['visit', isMeeting && visit && day ? `${day}, ${tFulfillment(`slots.${visit.slot}`)}` : ''],
    ['note', note],
  ] as const;

  // Without one the line stays open, for the customer to fill in.
  const place = [street, communeName, districtName, provinceName].filter(Boolean).join(', ');

  return [
    t('greeting'),
    ...goods.map(({ isAvailable, ...line }) => `- ${t(isAvailable ? 'line' : 'lineUnavailable', line)}`),
    ...facts.flatMap(([key, value]) => (value?.trim() ? t(key, { value: value.trim() }) : [])),
    ...(isMeeting ? [] : [t('address', { value: place })]),
  ].join('\n');
};
