'use client';

import { Button, EmptyState, StatusBadge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { type BuybackSummary, needsEvidence, type PawnSummary, requestPath, type TradeInService } from '../trade-in';

const SHOWN = 10;

export type ServiceRequests =
  | { readonly service: 'sell' | 'trade'; readonly requests: readonly BuybackSummary[] }
  | { readonly service: 'pawn'; readonly requests: readonly PawnSummary[] };

interface IRequestRow {
  readonly id: number;
  readonly name: string;
  readonly code: string;
  readonly createdAt: string;
  readonly status: string;
  readonly statusText: string;
  readonly next: string;
  readonly amount: string | null;
  /** The shop waits for this customer. */
  readonly isYourTurn: boolean;
}

const BUYBACK_TURN: ReadonlySet<BuybackSummary['status']> = new Set([
  'need_more_evidence',
  'quoted',
  'awaiting_acceptance',
]);
const PAWN_TURN: ReadonlySet<PawnSummary['status']> = new Set(['quoted', 'DUE_GRACE', 'OVERDUE_REVIEW']);

const useRows = (list: ServiceRequests): readonly IRequestRow[] => {
  const t = useTranslations('tradeIn');
  const { money } = useShopFormat();

  if (list.service === 'pawn')
    return list.requests.map((request) => {
      const { id, asset, code, createdAt, status, terms, webQuote, contractEvidenceIds } = request;
      const isInReview = status === 'accepted' && contractEvidenceIds.length > 0;
      const amountVnd = terms?.principalVnd ?? webQuote?.amountVnd ?? null;
      return {
        ...{ id, name: asset.name, code, createdAt, status, statusText: t(`pawnStatuses.${status}`) },
        next: t(isInReview ? 'pawn.contractInReview' : `pawnNext.${status}`),
        amount: amountVnd === null ? null : t(terms ? 'pawnAmount' : 'expectedAmount', { amount: money(amountVnd) }),
        isYourTurn: PAWN_TURN.has(status) || needsEvidence(request) || (status === 'accepted' && !isInReview),
      };
    });
  return list.requests.map((request) => {
    const { id, asset, code, createdAt, status, estimate, preliminaryOffer, finalOffer } = request;
    const offer = finalOffer ?? preliminaryOffer;
    const estimateVnd = estimate?.manualReview === null ? estimate.estimateVnd : null;
    const amountVnd = offer?.amountVnd ?? estimateVnd;
    return {
      ...{ id, name: asset.name, code, createdAt, status, statusText: t(`buybackStatuses.${status}`) },
      next: t(`buybackNext.${status}`),
      amount:
        amountVnd === null ? null : t(finalOffer ? 'finalAmount' : 'expectedAmount', { amount: money(amountVnd) }),
      isYourTurn: BUYBACK_TURN.has(status) || needsEvidence(request),
    };
  });
};

export interface IRequestListIslandProps {
  readonly list: ServiceRequests;
  readonly onNew: () => void;
}

/** What the customer sent for one service, the newest first. */
export const RequestListIsland = ({ list, onNew }: IRequestListIslandProps) => {
  const t = useTranslations('tradeIn');
  const { time } = useShopFormat();
  const [shown, setShown] = useState(SHOWN);
  const rows = useRows(list);
  const service: TradeInService = list.service;

  if (rows.length === 0)
    return (
      <EmptyState
        iconName="box"
        title={t('empty')}
        description={t('emptyHint')}
        action={
          <Button type="button" onClick={onNew}>
            {t('newRequest')}
          </Button>
        }
      />
    );
  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {rows.slice(0, shown).map(({ id, name, code, createdAt, status, statusText, next, amount, isYourTurn }) => (
          <li key={id} className="rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 font-semibold wrap-anywhere text-navy-950">{name}</h3>
              <StatusBadge status={status} label={statusText} />
            </div>
            <p className="mt-1 text-sm text-muted">{t('sentAt', { code, time: time(createdAt) })}</p>
            <p className="mt-2 text-sm leading-6 text-ink">{next}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-line pt-4">
              <p className="text-sm font-semibold text-ink tabular-nums">{amount ?? t('shopPrices')}</p>
              <Button asChild variant={isYourTurn ? 'primary' : 'secondary'}>
                <Link href={requestPath(service, id)} aria-label={t('openRequest', { code })}>
                  {t(isYourTurn ? 'continue' : 'detail')}
                </Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > shown ? (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => {
            setShown((count) => count + SHOWN);
          }}
        >
          {t('showMore')}
        </Button>
      ) : null}
    </div>
  );
};
