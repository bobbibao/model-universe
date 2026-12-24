'use client';

import { Button, Skeleton, StatusBadge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { MembershipBody } from '@/features/account/components/membership-body';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import { useRequest } from '@/features/requests/use-request';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Membership } from '../membership';
import { useEntryText } from '../use-entry-text';
import { OldPurchaseIsland } from './old-purchase.island';
import { RewardsIsland } from './rewards.island';
import { WalletIsland } from './wallet.island';

const SHOWN_ENTRIES = 10;

const askMembership = (): Promise<Membership> => answerOf(visitorApi().GET('/api/v1/loyalty'));

const PendingPoints = ({ pending }: Pick<Membership, 'pending'>) => {
  const t = useTranslations('loyalty');
  const { locale, date } = useShopFormat();

  return (
    <SectionCard title={t('pendingTitle')}>
      <p className="text-sm leading-6 text-muted">{t('pendingNote')}</p>
      {pending.length > 0 ? (
        <ul className="mt-3 divide-y divide-ivory-line">
          {pending.map(({ orderId, points, status, creditsAt }) => (
            <li key={orderId} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div className="min-w-0">
                <Link
                  href={`/order-history?order=${String(orderId)}`}
                  className="font-semibold text-ink underline-offset-4 hover:underline"
                >
                  {t('orderNumber', { order: orderId })}
                </Link>
                <p className="text-muted">
                  {creditsAt === null ? t(`pendingStates.${status}`) : t('creditsOn', { date: date(creditsAt) })}
                </p>
              </div>
              <span className="shrink-0 font-semibold text-brand tabular-nums">+{points.toLocaleString(locale)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </SectionCard>
  );
};

const PointsHistory = ({ history, rewards }: Pick<Membership, 'history' | 'rewards'>) => {
  const t = useTranslations('loyalty');
  const { locale, time } = useShopFormat();
  const textOf = useEntryText(rewards);
  const [shown, setShown] = useState(SHOWN_ENTRIES);

  return (
    <SectionCard title={t('history')}>
      {history.length === 0 ? <p className="text-sm text-muted">{t('historyEmpty')}</p> : null}
      <ol className="divide-y divide-ivory-line">
        {history.slice(0, shown).map((entry) => {
          const { title, detail } = textOf(entry);
          return (
            <li key={entry.id} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div className="min-w-0 leading-6">
                <p className="font-medium wrap-anywhere text-ink">{title}</p>
                {detail === null ? null : <p className="wrap-anywhere text-ink-muted">{detail}</p>}
                <p className="text-muted">
                  {time(entry.createdAt)}
                  {entry.balanceDelta > 0 && entry.lifetimeDelta === 0 ? ` · ${t('notForTier')}` : null}
                </p>
              </div>
              <span
                className={`shrink-0 font-semibold tabular-nums ${entry.balanceDelta < 0 ? 'text-ink' : 'text-brand'}`}
              >
                {entry.balanceDelta > 0 ? '+' : null}
                {entry.balanceDelta.toLocaleString(locale)}
              </span>
            </li>
          );
        })}
      </ol>
      {history.length > shown ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => {
            setShown((count) => count + SHOWN_ENTRIES);
          }}
        >
          {t('showMore')}
        </Button>
      ) : null}
    </SectionCard>
  );
};

const Workspace = () => {
  const t = useTranslations('loyalty');
  const { request: membership, error, reload } = useRequest(askMembership);
  const problem = useShownProblem(error);

  if (!membership) {
    if (problem === undefined)
      return (
        <div role="status">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-80 rounded-panel" />
        </div>
      );
    return (
      <Notice tone="danger">
        <p>{problem}</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => void reload()}>
          {t('retry')}
        </Button>
      </Notice>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
        <SectionCard
          title={t('title')}
          action={membership.active ? null : <StatusBadge status="paused" label={t('notOpen')} />}
        >
          <MembershipBody membership={membership} />
        </SectionCard>
        <PendingPoints pending={membership.pending} />
      </div>
      <SectionCard title={t('rewards')}>
        <p className="mb-4 text-sm leading-6 text-muted">{t('rewardsNote')}</p>
        <RewardsIsland membership={membership} onRedeemed={reload} />
      </SectionCard>
      <SectionCard title={t('wallet')}>
        <WalletIsland items={membership.wallet} onChange={reload} />
      </SectionCard>
      <PointsHistory history={membership.history} rewards={membership.rewards} />
      <SectionCard title={t('howTitle')}>
        <div className="space-y-3 text-sm leading-6 text-ink">
          <p>{t('howEarning')}</p>
          <p>{t('howBenefits')}</p>
          <p>{t('howTier')}</p>
        </div>
      </SectionCard>
      <SectionCard title={t('claimTitle')}>
        <p className="mb-5 text-sm leading-6 text-muted">{t('claimIntro')}</p>
        <OldPurchaseIsland claims={membership.claims} onSent={reload} />
      </SectionCard>
    </div>
  );
};

/** The points of a member and what they buy. */
export const MembershipIsland = () => {
  const t = useTranslations('loyalty');
  return (
    <AccountGateIsland guestIntro={t('guest')}>
      <Workspace />
    </AccountGateIsland>
  );
};
