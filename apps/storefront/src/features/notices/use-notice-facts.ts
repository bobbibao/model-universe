'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { Notice } from './notice';

const CODES = ['orderCode', 'code', 'carrierName', 'trackingNumber'] as const;
const AMOUNTS = [
  'amountVnd',
  'refundVnd',
  'proposedRefundVnd',
  'confirmedPaidVnd',
  'remainingVnd',
  'codAmountVnd',
] as const;
const TIMES = ['at', 'expiresAt', 'dueAt'] as const;
/** What the shop wrote to this customer. */
const WORDS = ['productName', 'address', 'meetingAddress', 'request', 'message', 'note'] as const;

const isFilled = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** The lines below the title of a notice: codes, amounts, times and the words of the shop. */
export const useNoticeFacts = (): ((notice: Notice) => readonly string[]) => {
  const t = useTranslations('notices');
  const { money, time } = useShopFormat();

  return ({ kind, details }) => {
    const facts: string[] = [];
    const codes = CODES.map((key) => details[key]).filter(isFilled);
    if (codes.length > 0) facts.push(t('codes', { codes: codes.join(' · ') }));
    if (kind === 'refund_update') {
      const status = details.payoutFailed ? 'payoutFailed' : details.status;
      if (isFilled(status) && t.has(`refundStatuses.${status}`)) facts.push(t(`refundStatuses.${status}`));
    }
    for (const group of ['partnerActions', 'listingActions'] as const) {
      const action = details.action;
      const isThisGroup = kind === (group === 'partnerActions' ? 'partner_update' : 'partner_listing_update');
      if (isThisGroup && isFilled(action) && t.has(`${group}.${action}`))
        facts.push(t(`${group}.${action}`, { id: Number(details.listingId) }));
    }
    const { outcome } = details;
    if (isFilled(outcome) && t.has(`supportOutcomes.${outcome}`)) facts.push(t(`supportOutcomes.${outcome}`));
    if (kind === 'loyalty_earned' && typeof details.points === 'number')
      facts.push(t('pointsEarned', { points: details.points }));
    for (const key of AMOUNTS) {
      const amountVnd = details[key];
      // A cancelled order without a payment has nothing to give back.
      if (typeof amountVnd === 'number' && amountVnd > 0) facts.push(t(`amounts.${key}`, { amount: money(amountVnd) }));
    }
    for (const key of TIMES) {
      const at = details[key];
      if (isFilled(at) && !Number.isNaN(Date.parse(at))) facts.push(t(`times.${key}`, { time: time(at) }));
    }
    for (const key of WORDS) {
      const words = details[key];
      if (isFilled(words)) facts.push(words);
    }
    const { reason } = details;
    if (kind === 'order_cancelled') {
      if (isFilled(reason) && t.has(`cancelReasons.${reason}`)) facts.push(t(`cancelReasons.${reason}`));
    } else if (isFilled(reason)) facts.push(reason);
    return [...new Set(facts)];
  };
};
