'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import type { Membership } from '@/features/loyalty/membership';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { AccountCard } from '../components/account-card';
import { MembershipBody } from '../components/membership-body';
import { useAccountProblem } from '../use-account-problem';
import { useAccount } from './account-gate.island';

const ID_DIGITS = 4;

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
