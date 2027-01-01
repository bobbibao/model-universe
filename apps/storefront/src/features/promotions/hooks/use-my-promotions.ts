import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { celebrateReward, type IReward } from '@/features/loyalty/utils/celebrate';
import { useRequest } from '@/features/requests/hooks/use-request';
import { useSession } from '@/features/session/components/session-provider';
import { useMember } from '@/features/session/hooks/use-member';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Drop, MyPromotions, Voucher } from '../utils/promotions';

/** What the signed-in member did and saved, and the one way to take something more. */
export const useMyPromotions = () => {
  const t = useTranslations('promotions');
  const tReward = useTranslations('rewardCelebration');
  const { notify } = useToast();
  const { account } = useSession();
  const isMember = useMember();
  const problemText = useAccountProblem();
  const [isBusy, setIsBusy] = useState(false);
  const memberId = account?.id;

  const ask = useCallback(
    () => (memberId === undefined ? Promise.resolve(null) : answerOf(visitorApi().GET('/api/v1/promotions/mine'))),
    [memberId],
  );
  const { request, error, reload } = useRequest<MyPromotions | null>(ask);
  const mine = memberId === undefined ? undefined : (request ?? undefined);
  const loadError = memberId === undefined || error === undefined ? undefined : problemText(error);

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

  const give = (reward: IReward, spentPoints = 0): void => {
    const { points } = reward;
    const balance = mine && points !== undefined ? mine.member.available - spentPoints + points : undefined;
    celebrateReward({ ...reward, balance });
    void reload();
  };

  const save = async ({ id, title }: Drop): Promise<void> => {
    const path = { couponId: id };
    const result = await take(() =>
      answerOf(visitorApi().POST('/api/v1/promotions/vouchers/{couponId}/claim', { params: { path } })),
    );
    if (result) give({ title: tReward('savedTitle'), voucher: { code: result.code, label: title } });
  };

  return {
    ...{ mine, loadError, isBusy, take, give, save, reload },
    savedCodeOf: ({ id }: Pick<Voucher, 'id'>) => mine?.saved.find(({ couponId }) => couponId === id)?.code,
  };
};
