/** A code that somebody saved or won. */
export interface IRewardVoucher {
  readonly code: string;
  /** What it gives, such as "Giảm 5%". */
  readonly label?: string | undefined;
}

/** What somebody just got, in the words of the page. The numbers and codes are those of the server. */
export interface IReward {
  readonly points?: number | undefined;
  /** The points after it; the card counts up to them. */
  readonly balance?: number | undefined;
  readonly title?: string | undefined;
  /** Where the points come from, for who was not there when they came. */
  readonly subtitle?: string | undefined;
  readonly voucher?: IRewardVoucher | undefined;
}

const REWARD_EVENT = 'store:points-earned';

/** Shows the full-screen celebration from anywhere in the shop. Nothing to celebrate, nothing shown. */
export const celebrateReward = (reward: IReward): void => {
  if ((reward.points ?? 0) > 0 || reward.voucher) dispatchEvent(new CustomEvent(REWARD_EVENT, { detail: reward }));
};

/** Answers with the way to stop listening. */
export const onReward = (show: (reward: IReward) => void): (() => void) => {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent) show(event.detail as IReward);
  };
  addEventListener(REWARD_EVENT, listener);
  return () => {
    removeEventListener(REWARD_EVENT, listener);
  };
};
