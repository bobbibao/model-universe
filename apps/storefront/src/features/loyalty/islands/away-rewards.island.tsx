'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { RewardDialogIsland } from '@/features/promotions/islands/reward-dialog.island';
import type { IReward } from '@/features/promotions/promotions';
import { useSession } from '@/features/session/islands/session-provider.island';
import { isEnglish } from '@/i18n/config';
import { hasOpenDialog } from '@/lib/open-dialog';
import { answerOf, visitorApi } from '@/lib/visitor-api';

const SHOW_AFTER_MS = 1500;

const seenKey = (customerId: number): string => `mu-reward-seen:${String(customerId)}`;

/** Tells a customer once of the points they got while they were away, such as those of a finished order. */
export const AwayRewardsIsland = () => {
  const t = useTranslations('reward');
  const isInEnglish = isEnglish(useLocale());
  const { account } = useSession();
  const customerId = account?.role === 'USER' ? account.id : null;
  const [shown, setShown] = useState<{ readonly reward: IReward; readonly balance: number }>();

  useEffect(() => {
    setShown(undefined);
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
      if (points <= 0) return;
      const [only] = fresh;
      // The server words where points come from in Vietnamese.
      const from = fresh.length === 1 && only && !isInEnglish ? only.reason : t('awayMany', { count: fresh.length });
      setShown({ reward: { title: t('awayTitle'), points, from }, balance });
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

  return (
    <RewardDialogIsland
      reward={shown?.reward}
      balance={shown?.balance}
      onClose={() => {
        setShown(undefined);
      }}
    />
  );
};
