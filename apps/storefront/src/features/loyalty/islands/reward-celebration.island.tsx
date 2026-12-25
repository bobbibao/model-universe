'use client';

import { useEffect, useRef } from 'react';
import { isMotionReduced } from '@/lib/use-count-up';
import { useOverlay } from '@/lib/use-overlay';
import { type IReward, onReward } from '../celebrate';
import { Confetti } from '../components/reward-effects';
import { useAwayRewards } from '../use-away-rewards';
import { RewardCardIsland } from './reward-card.island';

const LEAVE_MS = 220;

/** Once in the frame of every page: celebrates points and codes over the whole screen. */
export const RewardCelebrationIsland = () => {
  const { content, isClosing, show, close } = useOverlay<{ readonly reward: IReward; readonly run: number }>(LEAVE_MS);
  const run = useRef(0);
  useAwayRewards();

  useEffect(
    () =>
      onReward((reward) => {
        run.current += 1;
        show({ reward, run: run.current });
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
      {isMotionReduced() ? null : <Confetti key={`confetti-${String(content.run)}`} />}
      <RewardCardIsland key={content.run} reward={content.reward} onClose={close} />
    </div>
  );
};
