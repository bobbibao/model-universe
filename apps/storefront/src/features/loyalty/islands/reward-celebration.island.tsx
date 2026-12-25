'use client';

import { useEffect, useRef } from 'react';
import { isMotionReduced } from '@/lib/use-count-up';
import { useOverlay } from '@/lib/use-overlay';
import { type IReward, onReward } from '../celebrate';
import { useAwayRewards } from '../use-away-rewards';

const LEAVE_MS = 220;

/** Every page can celebrate, so none of them loads this before there is a reason. */
const loadParts = async () => {
  const [{ Confetti }, { RewardCardIsland: Card }] = await Promise.all([
    import('../components/reward-effects'),
    import('./reward-card.island'),
  ]);
  return { Confetti, Card };
};

interface ICelebration extends Awaited<ReturnType<typeof loadParts>> {
  readonly reward: IReward;
  readonly run: number;
}

/** Once in the frame of every page: celebrates points and codes over the whole screen. */
export const RewardCelebrationIsland = () => {
  const { content, isClosing, show, close } = useOverlay<ICelebration>(LEAVE_MS);
  const run = useRef(0);
  useAwayRewards();

  useEffect(
    () =>
      onReward((reward) => {
        run.current += 1;
        const celebration = { reward, run: run.current };
        loadParts().then(
          (parts) => {
            show({ ...parts, ...celebration });
          },
          // The points are there without it.
          () => undefined,
        );
      }),
    [show],
  );

  if (!content) return null;
  return (
    <div
      className={`reward-fx${isClosing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-fx-title"
    >
      <div className="reward-fx-backdrop" onClick={close} />
      {isMotionReduced() ? null : <content.Confetti key={`confetti-${String(content.run)}`} />}
      <content.Card key={content.run} reward={content.reward} onClose={close} />
    </div>
  );
};
