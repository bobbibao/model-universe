import type { AnswerOf, PostAnswerOf } from '@/lib/api-answer';

type Answer = AnswerOf<'/api/v1/promotions/hub'>;
/** The code of a drop is `null` for everybody; whoever saved it finds the code in `MyPromotions`. */
export type Promotions = Omit<Answer, 'drops'> & {
  readonly drops: readonly Omit<Answer['drops'][number], 'code'>[];
};
export type MyPromotions = AnswerOf<'/api/v1/promotions/mine'>;
export type Drop = Promotions['drops'][number];
/** A code everybody can type, or one to save first. */
export type Voucher = Promotions['standing'][number] | Drop;
export type Spin = PostAnswerOf<'/api/v1/promotions/wheel'>;

export const CHECK_IN_DAYS = 7;

/** The days of this week of the streak that are done; the eighth day starts a new week. */
export const daysDone = ({ doneToday, streak }: MyPromotions['checkIn']): number => {
  const days = streak % CHECK_IN_DAYS;
  return days === 0 && doneToday ? CHECK_IN_DAYS : days;
};

export const isDrop = (voucher: Voucher): voucher is Drop => 'claimLimit' in voucher;

/** How much of a limited voucher is gone; `null` without a limit. */
export const takenPercent = ({ claimLimit, remaining }: Pick<Drop, 'claimLimit' | 'remaining'>): number | null =>
  claimLimit === null || claimLimit === 0 ? null : Math.round(((claimLimit - (remaining ?? 0)) / claimLimit) * 100);

type PrizeText =
  | { readonly key: 'wheelPrizePoints'; readonly values: { readonly points: string } }
  | { readonly key: 'wheelPrizePercent'; readonly values: { readonly percent: string } }
  | { readonly key: 'wheelPrizeNone'; readonly values: Record<string, never> };

/** The server names the prizes in Vietnamese; `null` for one that is shown as it is. */
export const prizeTextOf = (label: string): PrizeText | null => {
  const points = /^\+(\d+) điểm$/.exec(label)?.[1];
  if (points !== undefined) return { key: 'wheelPrizePoints', values: { points } };
  const percent = /^Giảm (\d+)%$/.exec(label)?.[1];
  if (percent !== undefined) return { key: 'wheelPrizePercent', values: { percent } };
  return label === 'Chúc may mắn' ? { key: 'wheelPrizeNone', values: {} } : null;
};

/** What somebody just got, in the words of the page. */
export interface IReward {
  readonly title: string;
  readonly points?: number | undefined;
  readonly code?: string | null | undefined;
  /** Where the points come from, for who was not there when they came. */
  readonly from?: string | undefined;
}
