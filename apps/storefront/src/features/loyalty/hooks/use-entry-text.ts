import { useTranslations } from 'next-intl';
import { prizeTextOf } from '@/features/promotions/utils/promotions';
import { useShopFormat } from '@/hooks/use-shop-format';
import { type Membership, numberIn, type PointsEntry, textIn } from '../utils/membership';

interface IEntryText {
  readonly title: string;
  readonly detail: string | null;
}

/** What one line of the points history means: where the points came from, and the order, day or prize behind it. */
export const useEntryText = (rewards: Membership['rewards']): ((entry: PointsEntry) => IEntryText) => {
  const t = useTranslations('loyalty');
  const { money } = useShopFormat();

  return ({ kind, details, reason }) => {
    const title = t(`kinds.${kind}`);
    const order = numberIn(details, 'orderId');
    const eligibleVnd = numberIn(details, 'eligibleVnd');
    switch (kind) {
      case 'earn': {
        // Points for a review or a complete profile are earned too.
        const action = textIn(details, 'action');
        if (action === 'review_reward') return { title: t('entries.review'), detail: null };
        if (action === 'referral_friend') return { title: t('entries.referralFriend'), detail: null };
        if (action === 'referral_welcome') return { title: t('entries.referralWelcome'), detail: null };
        if (action === 'profile_completion') return { title: t('entries.profile'), detail: null };
        if (order === null || eligibleVnd === null) return { title, detail: null };
        return {
          title: t('entries.order', { order }),
          detail: t('entries.orderAmount', { amount: money(eligibleVnd) }),
        };
      }
      case 'reverse':
        return {
          title: order === null ? title : t('entries.reversed', { order }),
          detail: eligibleVnd === null ? null : t('entries.keptAmount', { amount: money(eligibleVnd) }),
        };
      case 'checkin': {
        const day = numberIn(details, 'day');
        return { title, detail: day === null ? null : t('entries.day', { day }) };
      }
      case 'wheel': {
        // "Vòng quay: +5 điểm": only the prize is news.
        const label = reason.replace(/^[^:]*:\s*/, '');
        const prize = prizeTextOf(label);
        const text = prize ? t(prize.key, prize.values) : label;
        return { title, detail: prize?.key === 'wheelPrizeNone' ? text : t('entries.prize', { prize: text }) };
      }
      case 'mission': {
        const mission = textIn(details, 'mission');
        return { title, detail: mission !== null && t.has(`missions.${mission}`) ? t(`missions.${mission}`) : null };
      }
      case 'historical': {
        const recognizedVnd = numberIn(details, 'recognizedVnd');
        return {
          title,
          detail: recognizedVnd === null ? null : t('entries.purchase', { amount: money(recognizedVnd) }),
        };
      }
      case 'adjust':
        return { title, detail: reason === '' ? null : reason };
      case 'redeem': {
        const rewardKey = textIn(details, 'rewardKey');
        // The shop can take a level of free shipping back; what somebody paid for it stays in their history.
        const shippingVnd = /^freeship-(\d+)$/.exec(rewardKey ?? '')?.[1];
        if (shippingVnd !== undefined)
          return { title, detail: t('freeshipTitle', { amount: money(Number(shippingVnd)) }) };
        const reward = rewards.find(({ key }) => key === rewardKey);
        if (!reward || reward.kind === 'freeship') return { title, detail: t('gift') };
        const value = reward.kind === 'fixed' ? money(reward.amount) : reward.amount;
        return { title, detail: t(`rewardTitles.${reward.kind}`, { value }) };
      }
    }
  };
};
