'use client';

import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useRequest } from '@/features/requests/use-request';
import { useSession } from '@/features/session/islands/session-provider.island';
import { useMember } from '@/features/session/use-member';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { IReward, MyPromotions, Promotions } from './promotions';

/** What the signed-in member did, saved and just got, and the one way to take something more. */
export const useMyPromotions = () => {
  const t = useTranslations('promotions');
  const { notify } = useToast();
  const { account } = useSession();
  const isMember = useMember();
  const problemText = useAccountProblem();
  const [isBusy, setIsBusy] = useState(false);
  const [reward, setReward] = useState<IReward>();
  const memberId = account?.id;

  const ask = useCallback(
    () => (memberId === undefined ? Promise.resolve(null) : answerOf(visitorApi().GET('/api/v1/promotions/mine'))),
    [memberId],
  );
  const { request, reload } = useRequest<MyPromotions | null>(ask);
  const mine = memberId === undefined ? undefined : (request ?? undefined);

  /** One thing at a time; `null` when the shop refused it or nobody is signed in. */
  const take = async <TAnswer>(send: () => Promise<TAnswer>): Promise<TAnswer | null> => {
    if (!isMember(t('signInFirst'))) return null;
    setIsBusy(true);
    try {
      return await send();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      await reload();
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const give = async (got: IReward): Promise<void> => {
    setReward(got);
    await reload();
  };

  const save = async (couponId: number): Promise<void> => {
    const path = { couponId };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/vouchers/{couponId}/claim', { params: { path } })),
    );
    if (result) await give({ title: t('savedTitle'), code: result.code });
  };

  return {
    ...{ mine, isBusy, take, give, save, reload, reward },
    savedCodeOf: ({ id }: Pick<Promotions['drops'][number], 'id'>) =>
      mine?.saved.find(({ couponId }) => couponId === id)?.code,
    clearReward: (): void => {
      setReward(undefined);
    },
  };
};
