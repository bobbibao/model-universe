'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/toast';
import { Link } from '@/i18n/navigation';
import { useCountUp } from '@/lib/use-count-up';
import type { IReward, IRewardVoucher } from '../celebrate';
import { Motes, Sparkles } from '../components/reward-effects';

const COPIED_FOR_MS = 1600;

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

const Medal = ({ hasPoints }: { readonly hasPoints: boolean }) => (
  <div className="reward-fx-medal">
    <span className="reward-fx-medal-halo" aria-hidden="true" />
    <span className="reward-fx-medal-ring" aria-hidden="true" />
    <span className="reward-fx-medal-coin">
      <img src="/brand/logo-full.webp?v=20261213" alt="Model Universe" />
    </span>
    <span className="reward-fx-medal-badge" aria-hidden="true">
      {hasPoints ? <StarIcon /> : <TicketIcon />}
    </span>
  </div>
);

const Ticket = ({ voucher: { code, label } }: { readonly voucher: IRewardVoucher }) => {
  const t = useTranslations('rewardCelebration');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, COPIED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  // The button itself tells that it worked.
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
    } catch {
      notify({ tone: 'warning', title: tCommon('copyFailed') });
    }
  };

  return (
    <div className="reward-fx-ticket">
      <span className="reward-fx-ticket-foil" aria-hidden="true" />
      <div>
        {label ? <strong>{label}</strong> : null}
        <code>{code}</code>
      </div>
      <button type="button" onClick={() => void copy()} className={isCopied ? 'is-copied' : undefined}>
        {t(isCopied ? 'copied' : 'copy')}
      </button>
    </div>
  );
};

export interface IRewardCardIslandProps {
  readonly reward: IReward;
  readonly onClose: () => void;
}

/** The picture, the points that count up and the code, ready to copy or to use. */
export const RewardCardIsland = ({ reward, onClose }: IRewardCardIslandProps) => {
  const t = useTranslations('rewardCelebration');
  const locale = useLocale();
  const { points = 0, balance, subtitle, voucher } = reward;
  const hasPoints = points > 0;
  const hasBalance = balance !== undefined && balance >= points && hasPoints;
  const shownPoints = useCountUp(points, { delayMs: 450, durationMs: 1100 });
  const shownBalance = useCountUp(balance ?? 0, {
    from: hasBalance ? balance - points : 0,
    ...{ delayMs: 900, durationMs: 1100 },
  });
  // The dialog itself has the focus, so that no button looks chosen before anybody touched one.
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="reward-fx-card" ref={card} tabIndex={-1} data-kind={hasPoints ? 'points' : 'voucher'}>
      <button type="button" className="reward-fx-close" onClick={onClose} aria-label={t('close')}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
      <div className="reward-fx-stage">
        <span className="reward-fx-art" aria-hidden="true" />
        <span className="reward-fx-rays" aria-hidden="true" />
        <span className="reward-fx-shine" aria-hidden="true" />
        <Sparkles />
      </div>
      <Medal hasPoints={hasPoints} />
      <Motes />
      <div className="reward-fx-body">
        <p className="reward-fx-eyebrow" id="reward-fx-title">
          {reward.title ?? t(hasPoints ? 'pointsTitle' : 'voucherTitle')}
        </p>
        {hasPoints ? (
          <p className="reward-fx-amount">
            +{shownPoints.toLocaleString(locale)}
            <span>{t('pointsUnit')}</span>
          </p>
        ) : null}
        {subtitle ? <p className="reward-fx-subtitle">{subtitle}</p> : null}
        {hasBalance ? (
          <p className="reward-fx-balance">{t('balance', { points: shownBalance.toLocaleString(locale) })}</p>
        ) : null}
        {voucher ? <Ticket voucher={voucher} /> : null}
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
};
