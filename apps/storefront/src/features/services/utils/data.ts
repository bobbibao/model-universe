import type { Locale } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { type CollectorServiceKey, SERVICE_FACTS } from './services';

const FACT_KEYS = {
  sell: 'factSell',
  trade: 'factTrade',
  pawn: 'factPawn',
  partner: 'factPartner',
  reserve: 'factReserve',
  loyalty: 'factLoyalty',
} as const satisfies Record<CollectorServiceKey, string>;

/** The one thing to know about a service before opening it. */
export const serviceFact = (locale: Locale, service: CollectorServiceKey): string => {
  const { sellMaxPercent, pawnPercent, holdMinPercent, holdMinDays, holdMaxDays } = SERVICE_FACTS;
  const percents: Partial<Record<CollectorServiceKey, number>> = {
    ...{ sell: sellMaxPercent, pawn: pawnPercent, reserve: holdMinPercent },
  };
  return textsFor(locale, 'serviceGuide')(FACT_KEYS[service], {
    percent: percents[service] ?? 0,
    ...{ minDays: holdMinDays, maxDays: holdMaxDays },
  });
};

const QUESTION_IDS = [
  'buyback-flow',
  'valuation-criteria',
  'hold-policy',
  'pawn-safety',
  'imperfect-models',
  'payout-speed',
  'cancel-policy',
  'remote-shipping',
] as const;
type QuestionId = (typeof QUESTION_IDS)[number];

export interface IServiceQuestion {
  readonly id: QuestionId;
  readonly badge: string;
  readonly question: string;
  readonly answer: string;
}

/** The questions people ask about the services, in the order of the services page. */
export const serviceQuestions = (
  locale: string,
  ids: readonly QuestionId[] = QUESTION_IDS,
): readonly IServiceQuestion[] => {
  const t = textsFor(locale, 'serviceQuestions');
  return ids.map((id) => ({
    id,
    badge: t(`${id}.badge`),
    question: t(`${id}.question`),
    answer: t(`${id}.answer`, SERVICE_FACTS),
  }));
};

const QUESTIONS_OF_SERVICE = {
  sell: ['buyback-flow', 'valuation-criteria', 'imperfect-models', 'payout-speed', 'cancel-policy', 'remote-shipping'],
  trade: ['valuation-criteria', 'imperfect-models', 'remote-shipping'],
  pawn: ['pawn-safety', 'remote-shipping'],
} as const satisfies Partial<Record<CollectorServiceKey, readonly QuestionId[]>>;

export const faqForService = (
  locale: string,
  service: keyof typeof QUESTIONS_OF_SERVICE,
): readonly IServiceQuestion[] => serviceQuestions(locale, QUESTIONS_OF_SERVICE[service]);
