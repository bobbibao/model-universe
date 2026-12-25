'use client';

import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import type { Pawn } from '../utils/trade-in';
import { type PawnTerms, usePercent } from './pawn-terms';

type PawnEvent = Pawn['events'][number];

const termsOf = ({ terms, acceptedTerms }: PawnEvent['details']): PawnTerms | null =>
  // The server writes both itself, as the terms of the contract.
  ((terms ?? acceptedTerms) as PawnTerms | null | undefined) ?? null;

const textsOf = (...values: readonly unknown[]): readonly string[] =>
  values.filter((value) => typeof value === 'string');

const PastTerms = ({ terms }: { readonly terms: PawnTerms }) => {
  const t = useTranslations('pawn');
  const tPolicy = useTranslations('policy');
  const { money } = useShopFormat();
  const percent = usePercent();
  const { contractText, disposalAfterGrace: isDisposalAgreed, policy, principalVnd, termDays } = terms;
  return (
    <>
      <p>
        {t('customerPrincipal')}: {money(principalVnd)} · {t('dailyRate')}: {percent(policy.dailyRateBasisPoints)} ·{' '}
        {t('customerTermDays')}: {termDays}
      </p>
      <p>
        {tPolicy(`values.${policy.dayCount}`)} · {tPolicy(`values.${policy.rounding}`)} ·{' '}
        {tPolicy(`values.${policy.interestStopEvent}`)}
      </p>
      <p className="whitespace-pre-line">{contractText}</p>
      <p>{t(isDisposalAgreed ? 'disposalAgreed' : 'disposalNotAgreed')}</p>
    </>
  );
};

const EventDetails = ({ details }: Pick<PawnEvent, 'details'>) => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  const { amountVnd, oldDueAt, newDueAt } = details;
  const terms = termsOf(details);
  const notes = textsOf(details.reason, details.inspection);
  const references = textsOf(
    ...[details.contractReference, details.custodyReference, details.externalReference, details.disposalReference],
  );
  if (!terms && notes.length === 0 && references.length === 0 && !oldDueAt) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer underline">{t('historyDetails')}</summary>
      <div className="mt-2 space-y-2">
        {terms && <PastTerms terms={terms} />}
        {typeof amountVnd === 'number' && <p>{money(amountVnd)}</p>}
        {notes.map((note) => (
          <p className="whitespace-pre-line" key={note}>
            {note}
          </p>
        ))}
        {references.map((reference) => (
          <p className="break-all" key={reference}>
            {reference}
          </p>
        ))}
        {typeof oldDueAt === 'string' && typeof newDueAt === 'string' && (
          <p>
            {short(oldDueAt)} → {short(newDueAt)}
          </p>
        )}
      </div>
    </details>
  );
};

/** Every step of a contract, with the terms and decisions it left. */
export const PawnHistory = ({ events }: Pick<Pawn, 'events'>) => {
  const t = useTranslations('pawn');
  const tBuyback = useTranslations('buyback');
  const { short } = useShownTime();
  return (
    <div className="border-t border-slate-200 pt-5">
      <h3 className="font-bold">{tBuyback('history')}</h3>
      <ol className="mt-3 space-y-3">
        {events.map(({ id, action, createdAt, details }) => (
          <li className="mu-note" key={id}>
            <span className="font-semibold">{t.has(`events.${action}`) ? t(`events.${action}`) : action}</span> ·{' '}
            {short(createdAt)}
            <EventDetails details={details} />
          </li>
        ))}
      </ol>
    </div>
  );
};

/** The money that moved for a contract, as the shop verified it. */
export const PawnPayments = ({ payments }: Pick<Pawn, 'payments'>) => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  const { short } = useShownTime();
  return payments.length === 0 ? null : (
    <div>
      <h3 className="font-bold">{t('payments')}</h3>
      <ol className="mt-3 space-y-3">
        {payments.map(({ id, kind, amountVnd, createdAt, externalReference }) => (
          <li className="mu-note" key={id}>
            {t(`paymentKinds.${kind}`)} · {money(amountVnd)} · {short(createdAt)}
            <p className="break-all">{externalReference}</p>
          </li>
        ))}
      </ol>
    </div>
  );
};
