'use client';

import { useTranslations } from 'next-intl';
import { type GuideServiceKey, SERVICE_FACTS } from '../utils/services';

/** The one thing to know about a service before opening it. */
export const useServiceFact = (): ((service: GuideServiceKey) => string) => {
  const t = useTranslations('serviceGuide');
  const { sellMaxPercent, pawnPercent, holdMinPercent, holdMinDays, holdMaxDays } = SERVICE_FACTS;
  const facts: Readonly<Record<GuideServiceKey, string>> = {
    sell: t('factSell', { percent: sellMaxPercent }),
    trade: t('factTrade'),
    pawn: t('factPawn', { percent: pawnPercent }),
    reserve: t('factReserve', { percent: holdMinPercent, minDays: holdMinDays, maxDays: holdMaxDays }),
    partner: t('factPartner'),
  };
  return (service) => facts[service];
};
