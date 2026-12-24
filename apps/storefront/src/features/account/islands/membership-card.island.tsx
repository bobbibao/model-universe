'use client';

import { Button } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import type { AnswerOf } from '@/lib/api-answer';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { AccountCard } from '../components/account-card';
import { useAccountProblem } from '../use-account-problem';
import { useAccount } from './account-gate.island';

type Membership = AnswerOf<'/api/v1/loyalty'>;

const POINT_FIELDS = ['available', 'lifetime', 'used', 'debt'] as const;
const ID_DIGITS = 4;

const MembershipBody = ({ membership }: { readonly membership: Membership }) => {
  const t = useTranslations('membership');
  const tTiers = useTranslations('tiers');
  const locale = useLocale();
  const { balances, active: isActive } = membership;
  const { tier, nextTier } = balances;
  // The shop can add a tier before this page has a word for it.
  const tierName = (name: string): string => (tTiers.has(name) ? tTiers(name) : name);

  return (
    <>
      <p className="text-sm text-muted">
        {t('tier')}
        <strong className="block text-title-sm font-semibold text-navy-950">{tierName(tier.name)}</strong>
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-4">
        {POINT_FIELDS.map((field) => (
          <div key={field}>
            <dt className="text-xs text-muted">{t(field)}</dt>
            <dd className="text-lg font-semibold text-ink tabular-nums">{balances[field].toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>
      {nextTier ? (
        <div className="mt-5">
          <progress
            aria-label={t('progress')}
            value={balances.lifetime}
            max={nextTier.points}
            className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-ivory-line [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-ivory-line [&::-webkit-progress-value]:bg-brand"
          />
          <p className="mt-1.5 text-sm text-muted">
            {t('nextTier', {
              points: Math.max(0, nextTier.points - balances.lifetime).toLocaleString(locale),
              tier: tierName(nextTier.name),
            })}
          </p>
        </div>
      ) : null}
      {isActive ? null : <p className="mt-4 text-sm text-muted">{t('pending')}</p>}
    </>
  );
};

export const MembershipCardIsland = () => {
  const t = useTranslations('membership');
  const tAccount = useTranslations('account');
  const problemText = useAccountProblem();
  const { id } = useAccount();
  const [membership, setMembership] = useState<Membership>();
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setMembership(await answerOf(visitorApi().GET('/api/v1/loyalty')));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AccountCard
      title={t('title')}
      iconName="crown"
      action={
        <Button asChild variant="secondary">
          <Link href="/services/loyalty">{t('benefits')}</Link>
        </Button>
      }
    >
      <p className="mb-3 text-xs text-muted">{t('collectorId', { id: String(id).padStart(ID_DIGITS, '0') })}</p>
      {membership ? <MembershipBody membership={membership} /> : null}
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
            {tAccount('retry')}
          </button>
        </Notice>
      )}
      {!membership && problem === undefined ? <p role="status">{t('loading')}</p> : null}
    </AccountCard>
  );
};
