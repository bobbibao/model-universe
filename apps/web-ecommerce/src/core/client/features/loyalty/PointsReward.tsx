'use client';

import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { copyText } from '@/shared/client/utils/copyText';
import Link from '@/i18n/navigation';
import PromotionApi from '@/core/client/api/Promotion';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import { lockPageScroll } from '@/shared/client/utils/scrollLock';
import { POINTS_EARNED_EVENT, celebrateReward, type PointsEarned } from './celebratePoints';

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Counts from `from` to `to` with an ease-out curve; lands on `to` at once when motion is reduced.
function useCountUp(from: number, to: number, delay = 450, duration = 1100) {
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
  }, [from, to, delay, duration]);
  return value;
}

const CONFETTI_COLOURS = ['#e3b341', '#f4d27a', '#1f9d6b', '#7ee0b5', '#ffffff', '#102a43'];

// One burst of confetti from the centre of the screen: each piece flies out to a random point, spins and falls.
function Confetti({ seed }: { seed: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 64 }, (_, index) => {
        const angle = Math.random() * Math.PI * 2,
          distance = 180 + Math.random() * 420;
        return {
          index,
          style: {
            '--x': `${Math.round(Math.cos(angle) * distance)}px`,
            '--y': `${Math.round(Math.sin(angle) * distance * 0.7 - 120)}px`,
            '--r': `${Math.round(Math.random() * 720 - 360)}deg`,
            '--d': `${(Math.random() * 0.25).toFixed(2)}s`,
            '--t': `${(1.6 + Math.random() * 1.2).toFixed(2)}s`,
            '--c': CONFETTI_COLOURS[index % CONFETTI_COLOURS.length],
            '--w': `${6 + Math.round(Math.random() * 6)}px`,
            '--h': `${index % 3 === 0 ? 6 : 12 + Math.round(Math.random() * 8)}px`,
            '--br': index % 3 === 0 ? '50%' : '2px',
          } as CSSProperties,
        };
      }),
    // A new burst for every celebration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed],
  );
  return (
    <div className="reward-fx-confetti" aria-hidden="true">
      {pieces.map((piece) => (
        <i key={piece.index} style={piece.style} />
      ))}
    </div>
  );
}

const Sparkle = ({ style }: { style: CSSProperties }) => (
  <svg className="reward-fx-sparkle" style={style} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" />
  </svg>
);

const SPARKLES = [
  { left: '10%', top: '20%', '--s': '18px', '--d': '0.2s' },
  { left: '84%', top: '14%', '--s': '24px', '--d': '0.7s' },
  { left: '76%', top: '58%', '--s': '14px', '--d': '1.1s' },
  { left: '16%', top: '62%', '--s': '12px', '--d': '1.5s' },
  { left: '60%', top: '8%', '--s': '10px', '--d': '0.4s' },
] as unknown as CSSProperties[];

// Gold motes rising through the dark lower half of the card.
const MOTES = Array.from({ length: 14 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  '--d': `${((index * 0.53) % 4).toFixed(2)}s`,
  '--t': `${(4 + ((index * 0.7) % 3)).toFixed(2)}s`,
  '--s': `${2 + (index % 3)}px`,
})) as unknown as CSSProperties[];

const StarIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8L12 2.8z" />
  </svg>
);
const TicketIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M3 8.5V6.8c0-.4.4-.8.8-.8h16.4c.4 0 .8.4.8.8v1.7a2.5 2.5 0 0 0 0 5v1.7c0 .4-.4.8-.8.8H3.8c-.4 0-.8-.4-.8-.8v-1.7a2.5 2.5 0 0 0 0-5Z" />
    <path d="M14.5 6v12" strokeDasharray="1.6 2.2" />
  </svg>
);

function RewardCard({ reward, onClose }: { reward: PointsEarned & { run: number }; onClose: () => void }) {
  const t = useTranslations('rewardCelebration');
  const common = useTranslations('common');
  const locale = useLocale();
  const points = reward.points ?? 0;
  const amount = useCountUp(0, points);
  const hasBalance = typeof reward.balance === 'number' && reward.balance >= points && points > 0;
  const balance = useCountUp(hasBalance ? reward.balance! - points : 0, reward.balance ?? 0, 900);
  const [copied, setCopied] = useState(false);
  // Focus moves into the dialog itself, so no button wears a focus ring before the customer touches anything.
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus({ preventScroll: true }), []);
  const voucher = reward.voucher;
  const copy = () => {
    if (!voucher) return;
    // Success shows on the button itself; a failure gets a toast so the customer knows to copy the code by hand.
    void copyText(voucher.code, { done: '', failed: common('copyFailed') }, { quietSuccess: true }).then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };
  const title = reward.title || (points > 0 ? t('pointsTitle') : t('voucherTitle'));
  return (
    <div className="reward-fx-card" ref={card} tabIndex={-1} data-kind={points > 0 ? 'points' : 'voucher'}>
      <button type="button" className="reward-fx-close" onClick={onClose} aria-label={t('close')}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
      <div className="reward-fx-stage">
        <span className="reward-fx-art" aria-hidden="true" />
        <span className="reward-fx-rays" aria-hidden="true" />
        <span className="reward-fx-shine" aria-hidden="true" />
        {SPARKLES.map((style, index) => (
          <Sparkle key={index} style={style} />
        ))}
      </div>
      <div className="reward-fx-medal">
        <span className="reward-fx-medal-halo" aria-hidden="true" />
        <span className="reward-fx-medal-ring" aria-hidden="true" />
        <span className="reward-fx-medal-coin">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-full.webp?v=20261213" alt="Model Universe" />
        </span>
        <span className="reward-fx-medal-badge" aria-hidden="true">
          {points > 0 ? <StarIcon /> : <TicketIcon />}
        </span>
      </div>
      <div className="reward-fx-motes" aria-hidden="true">
        {MOTES.map((style, index) => (
          <i key={index} style={style} />
        ))}
      </div>
      <div className="reward-fx-body">
        <p className="reward-fx-eyebrow" id="reward-fx-title">
          {title}
        </p>
        {points > 0 && (
          <p className="reward-fx-amount">
            +{amount.toLocaleString(locale)}
            <span>{t('pointsUnit')}</span>
          </p>
        )}
        {reward.subtitle && <p className="reward-fx-subtitle">{reward.subtitle}</p>}
        {hasBalance && <p className="reward-fx-balance">{t('balance', { points: balance.toLocaleString(locale) })}</p>}
        {voucher && (
          <div className="reward-fx-ticket">
            <span className="reward-fx-ticket-foil" aria-hidden="true" />
            <div>
              {voucher.label && <strong>{voucher.label}</strong>}
              <code>{voucher.code}</code>
            </div>
            <button type="button" onClick={copy} className={copied ? 'is-copied' : undefined}>
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
        )}
        <div className="reward-fx-actions">
          {voucher ? (
            <Link href="/cart" className="reward-fx-primary" onClick={onClose}>
              {t('useNow')}
            </Link>
          ) : (
            <button type="button" className="reward-fx-primary" onClick={onClose}>
              {t('great')}
            </button>
          )}
          <Link href="/user-profile?section=membership" className="reward-fx-secondary" onClick={onClose}>
            {t('openWallet')}
          </Link>
        </div>
      </div>
    </div>
  );
}

const seenKey = (userId: number) => `mu-reward-seen:${userId}`;

// Points granted while the customer was away (a completed order, an approved claim): celebrated once on the next
// visit. The first visit on a device only records where the ledger stands, so old points are never replayed.
function useAwayRewards(userId: number | undefined, t: ReturnType<typeof useTranslations>) {
  useEffect(() => {
    if (!userId || sessionStorage.getItem(seenKey(userId))) return;
    sessionStorage.setItem(seenKey(userId), '1');
    let cancelled = false;
    const timer = setTimeout(async () => {
      const recent = await PromotionApi.recentRewards();
      if (cancelled || !recent) return;
      const stored = Number(localStorage.getItem(seenKey(userId)));
      localStorage.setItem(seenKey(userId), String(recent.latestId));
      if (!stored) return;
      const fresh = recent.rewards.filter((reward) => reward.id > stored);
      const points = fresh.reduce((sum, reward) => sum + reward.points, 0);
      if (points > 0)
        celebrateReward({
          points,
          balance: recent.balance ?? undefined,
          title: t('awayTitle'),
          subtitle: fresh.length === 1 ? fresh[0].reason : t('awayMany', { count: fresh.length }),
        });
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId, t]);
}

// Mounted once in the store layout; listens for celebrateReward() / celebratePoints() (./celebratePoints) and shows a
// full-screen celebration: the mascot artwork with the logo, a confetti burst, the amount counting up and, for a
// voucher, the code ready to copy or use.
export default function PointsRewardHost() {
  const t = useTranslations('rewardCelebration');
  const { user } = useCurrentUser();
  const [reward, setReward] = useState<(PointsEarned & { run: number }) | null>(null);
  const [closing, setClosing] = useState(false);
  useAwayRewards(user?.id, t);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(
      () => {
        setReward(null);
        setClosing(false);
      },
      reducedMotion() ? 0 : 220,
    );
  }, []);

  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<PointsEarned>).detail;
      if (!detail) return;
      setClosing(false);
      setReward({ ...detail, run: Date.now() });
    };
    window.addEventListener(POINTS_EARNED_EVENT, listener);
    return () => window.removeEventListener(POINTS_EARNED_EVENT, listener);
  }, []);

  useEffect(() => {
    if (!reward) return;
    const release = lockPageScroll({ keepScrollbarGap: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      window.removeEventListener('keydown', onKey);
    };
  }, [reward, close]);

  if (!reward) return null;
  return (
    <div
      className={`reward-fx${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-fx-title"
    >
      <div className="reward-fx-backdrop" onClick={close} />
      {!reducedMotion() && <Confetti seed={reward.run} />}
      <RewardCard key={reward.run} reward={reward} onClose={close} />
    </div>
  );
}
