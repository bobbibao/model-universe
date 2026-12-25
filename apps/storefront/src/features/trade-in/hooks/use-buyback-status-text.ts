'use client';

import { useTranslations } from 'next-intl';
import { type BuybackSummary, sideOf } from '../utils/trade-in';

type StatusOf = Pick<BuybackSummary, 'status' | 'tradeQuote'>;

/** A trade is settled both ways, so its last states name who owes the difference. */
export const useBuybackStatusText = (): ((request: StatusOf) => string) => {
  const t = useTranslations('buyback');
  return ({ status, tradeQuote }) => {
    if (tradeQuote && status === 'completed') return t('tradeCompleted');
    const differenceVnd = tradeQuote?.differenceVnd ?? null;
    if (status === 'awaiting_payout' && differenceVnd !== null) return t(`tradeAwaiting.${sideOf(differenceVnd)}`);
    return t(`status.${status}`);
  };
};
