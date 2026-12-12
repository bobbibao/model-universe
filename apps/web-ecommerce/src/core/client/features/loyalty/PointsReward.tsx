'use client';

import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import { POINTS_EARNED_EVENT, type PointsEarned } from './celebratePoints';

const VISIBLE_MS = 5200;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Counts from `from` to `to` with an ease-out curve; lands on `to` at once when motion is reduced.
function useCountUp(from: number, to: number, run: number, delay = 250, duration = 900) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    if (reducedMotion()) {
      setValue(to);
      return;
    }
    setValue(from);
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      setValue(Math.round(from + (to - from) * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, run, delay, duration]);
  return value;
}

const PointsCard = ({ earned, run, onClose }: { earned: PointsEarned; run: number; onClose: () => void }) => {
  const t = useTranslations('reviewRewards');
  const locale = useLocale();
  const points = useCountUp(0, earned.points, run);
  const hasBalance = typeof earned.balance === 'number' && earned.balance >= earned.points;
  const balance = useCountUp(hasBalance ? earned.balance! - earned.points : 0, earned.balance ?? 0, run, 450);
  return (
    <div className="points-reward" role="status" aria-live="polite">
      <div className="points-reward-coin" aria-hidden="true">
        <span className="points-reward-ring" />
        {Array.from({ length: 8 }, (_, index) => (
          <i key={index} style={{ '--i': index } as CSSProperties} />
        ))}
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8L12 2.8z" />
        </svg>
      </div>
      <div className="points-reward-text">
        <small>{earned.title || t('earnedTitle')}</small>
        <strong>
          +{points.toLocaleString(locale)} <span>{t('pointsUnit')}</span>
        </strong>
        {hasBalance && (
          <span className="points-reward-balance">{t('balance', { points: balance.toLocaleString(locale) })}</span>
        )}
      </div>
      <div className="points-reward-actions">
        <button type="button" onClick={onClose} aria-label={t('close')}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
        <Link href="/user-profile?section=membership" onClick={onClose}>
          {t('openWallet')}
        </Link>
      </div>
      <span className="points-reward-timer" style={{ animationDuration: `${VISIBLE_MS}ms` }} aria-hidden="true" />
    </div>
  );
};

// Mounted once in the store layout; listens for celebratePoints() (./celebratePoints).
export default function PointsRewardHost() {
  const [earned, setEarned] = useState<(PointsEarned & { run: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const close = useCallback(() => {
    clearTimeout(timer.current);
    setEarned(null);
  }, []);

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<PointsEarned>).detail;
      if (!detail?.points) return;
      clearTimeout(timer.current);
      setEarned({ ...detail, run: Date.now() });
      timer.current = setTimeout(() => setEarned(null), VISIBLE_MS);
    };
    window.addEventListener(POINTS_EARNED_EVENT, listener);
    return () => {
      window.removeEventListener(POINTS_EARNED_EVENT, listener);
      clearTimeout(timer.current);
    };
  }, []);

  if (!earned) return null;
  return <PointsCard key={earned.run} earned={earned} run={earned.run} onClose={close} />;
}
