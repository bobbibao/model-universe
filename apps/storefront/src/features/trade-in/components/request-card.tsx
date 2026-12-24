'use client';

import { Button, StatusBadge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { type BuybackSummary, needsEvidence, type PawnSummary, requestPath, type TradeInService } from '../trade-in';

export type ServiceRequests =
  | { readonly service: 'sell' | 'trade'; readonly requests: readonly BuybackSummary[] }
  | { readonly service: 'pawn'; readonly requests: readonly PawnSummary[] };

export interface IRequestRow {
  readonly service: TradeInService;
  readonly id: number;
  readonly name: string;
  readonly code: string;
  readonly createdAt: string;
  readonly status: BuybackSummary['status'] | PawnSummary['status'];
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

export const useRequestRows = (list: ServiceRequests): readonly IRequestRow[] => {
  const t = useTranslations('tradeIn');
  const { money } = useShopFormat();

  if (list.service === 'pawn')
    return list.requests.map((request) => {
      const { id, asset, code, createdAt, status, terms, webQuote, contractEvidenceIds } = request;
      const isInReview = status === 'accepted' && contractEvidenceIds.length > 0;
      const amountVnd = terms?.principalVnd ?? webQuote?.amountVnd ?? null;
      return {
        ...{
          service: list.service,
          id,
          name: asset.name,
          code,
          createdAt,
          status,
          statusText: t(`pawnStatuses.${status}`),
        },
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
      ...{
        service: list.service,
        id,
        name: asset.name,
        code,
        createdAt,
        status,
        statusText: t(`buybackStatuses.${status}`),
      },
      next: t(`buybackNext.${status}`),
      amount:
        amountVnd === null ? null : t(finalOffer ? 'finalAmount' : 'expectedAmount', { amount: money(amountVnd) }),
      isYourTurn: BUYBACK_TURN.has(status) || needsEvidence(request),
    };
  });
};

/** One request: where it stands, what comes next and its amount. */
export const RequestCard = ({ row, label }: { readonly row: IRequestRow; readonly label?: string | undefined }) => {
  const t = useTranslations('tradeIn');
  const { time } = useShopFormat();
  const { service, id, name, code, createdAt, status, statusText, next, amount, isYourTurn } = row;
  return (
    <article className="flex h-full flex-col rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 font-semibold wrap-anywhere text-navy-950">{name}</h2>
        <StatusBadge status={status} label={statusText} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {label === undefined ? null : `${label} · `}
        {t('sentAt', { code, time: time(createdAt) })}
      </p>
      <p className="mt-2 mb-4 text-sm leading-6 text-ink">{next}</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-ivory-line pt-4">
        <p className="text-sm font-semibold text-ink tabular-nums">{amount ?? t('shopPrices')}</p>
        <Button asChild variant={isYourTurn ? 'primary' : 'secondary'}>
          <Link href={requestPath(service, id)}>
            {t(isYourTurn ? 'continue' : 'detail')}
            <span className="sr-only"> {code}</span>
          </Link>
        </Button>
      </div>
    </article>
  );
};
