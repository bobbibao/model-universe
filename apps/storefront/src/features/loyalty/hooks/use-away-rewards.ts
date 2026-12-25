'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useSession } from '@/features/session/components/session-provider';
import { isEnglish } from '@/i18n/config';
import { hasOpenDialog } from '@/lib/open-dialog';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { celebrateReward } from '../utils/celebrate';

const SHOW_AFTER_MS = 1500;

const seenKey = (customerId: number): string => `mu-reward-seen:${String(customerId)}`;

/** Tells a customer once of the points they got while they were away, such as those of a finished order. */
export const useAwayRewards = (): void => {
  const t = useTranslations('rewardCelebration');
  const isInEnglish = isEnglish(useLocale());
  const { account } = useSession();
  const customerId = account?.role === 'USER' ? account.id : null;

  useEffect(() => {
    if (customerId === null) return undefined;
    const key = seenKey(customerId);
    let isCurrent = true;
    const tell = async (): Promise<void> => {
      // Once in each visit.
      if (sessionStorage.getItem(key) !== null) return;
      sessionStorage.setItem(key, '1');
      const { balance, latestId, rewards } = await answerOf(visitorApi().GET('/api/v1/promotions/rewards/recent'));
      if (!isCurrent || hasOpenDialog()) return;
      const seen = localStorage.getItem(key);
      localStorage.setItem(key, String(latestId));
      // The first visit on a device only remembers where the points stand, so that no old ones come back.
      if (seen === null) return;
      const fresh = rewards.filter(({ id }) => id > Number(seen));
      const points = fresh.reduce((sum, reward) => sum + reward.points, 0);
      const [only] = fresh;
      // The server words where points come from in Vietnamese.
      const subtitle =
        fresh.length === 1 && only && !isInEnglish ? only.reason : t('awayMany', { count: fresh.length });
      celebrateReward({ points, balance, title: t('awayTitle'), subtitle });
    };
    const timer = setTimeout(() => {
      // Without storage, or when the server does not answer, the points still stand in the wallet.
      tell().catch(() => undefined);
    }, SHOW_AFTER_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [customerId, isInEnglish, t]);
};
