'use client';

import { Button, EmptyState, Icon, Image, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { HoldStateBadge } from '../components/hold-state-badge';
import { deadlineTextOf, holdPath, type HoldSummary } from '../hold';

const HoldCard = ({ hold }: { readonly hold: HoldSummary }) => {
  const t = useTranslations('holds');
  const { money, time } = useShopFormat();
  const { id, productName, imageUrl, quantity, status, paidVnd, totalVnd, orderId, expiresAt } = hold;
  const isWaiting = status === 'awaiting_payment';

  return (
    <li className="rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm sm:p-5">
      <div className="flex items-start gap-4">
        <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
          <Image src={imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
        </span>
        <div className="min-w-0 grow">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 font-semibold wrap-anywhere text-navy-950">
              {productName} × {quantity}
            </h3>
            <HoldStateBadge status={status} />
          </div>
          <p className="mt-1 text-sm text-muted">{t('holdTitle', { id })}</p>
          <p className="mt-2 text-sm text-ink tabular-nums">
            {orderId === null
              ? t('paidOf', { paid: money(paidVnd), total: money(totalVnd) })
              : t('restOnOrder', { deposit: money(paidVnd), order: orderId })}
          </p>
          {deadlineTextOf(hold) === null && expiresAt !== null ? (
            <p className="mt-1 text-sm text-ink">{t('keptUntil', { time: time(expiresAt) })}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-4 flex justify-end border-t border-ivory-line pt-4">
        <Button asChild variant={isWaiting ? 'primary' : 'secondary'}>
          <Link href={holdPath(id)}>
            {t(isWaiting ? 'payDeposit' : 'detail')}
            <span className="sr-only"> {t('holdTitle', { id })}</span>
          </Link>
        </Button>
      </div>
    </li>
  );
};

/** What the shop keeps, or kept, for this customer. */
export const HoldListIsland = () => {
  const t = useTranslations('holds');
  const problemText = useAccountProblem();
  const [holds, setHolds] = useState<readonly HoldSummary[]>();
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setHolds(await answerOf(visitorApi().GET('/api/v1/reservations')));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="holds-title" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="holds-title" className="text-title-sm font-semibold text-navy-950">
            {t('title')}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">{t('intro')}</p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/services/reserve">{t('howItWorks')}</Link>
        </Button>
      </div>
      {problem === undefined ? null : (
        <Notice tone="danger">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {t('retry')}
          </button>
        </Notice>
      )}
      {!holds && problem === undefined ? (
        <div role="status" className="space-y-4">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-40 rounded-panel" />
          <Skeleton className="h-40 rounded-panel" />
        </div>
      ) : null}
      {holds?.length === 0 ? (
        <EmptyState
          iconName="calendar"
          title={t('empty')}
          description={t('emptyHint')}
          action={
            <Button asChild variant="secondary">
              <Link href="/cua-hang">
                <Icon name="search" size={16} />
                {t('findModel')}
              </Link>
            </Button>
          }
        />
      ) : null}
      {holds && holds.length > 0 ? (
        <ul className="space-y-4">
          {holds.map((hold) => (
            <HoldCard key={hold.id} hold={hold} />
          ))}
        </ul>
      ) : null}
    </section>
  );
};
