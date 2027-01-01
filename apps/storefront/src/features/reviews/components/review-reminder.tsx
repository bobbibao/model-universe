'use client';

import { REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ProductImage } from '@/components/product/product-image';
import { useSession } from '@/features/session/components/session-provider';
import { usePathname } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { PendingReview } from '../utils/review';
import type { ReviewSheet } from './review-sheet';

const STORAGE_KEY = 'mu:review-prompt';
const PAUSE_MS = 3 * 24 * 60 * 60 * 1000;
/** Pages with a way to review of their own, or with a bar at the foot. */
const HIDDEN_ON = /^\/(?:san-pham\/|shop\/product\/|cart(?:\/|$)|auth\/)/;

/** "Later" holds for three days, or until one more product can be reviewed. */
const isPaused = (count: number): boolean => {
  try {
    const paused: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof paused !== 'object' || paused === null || !('at' in paused) || !('count' in paused)) return false;
    return Number(paused.count) >= count && Date.now() - Number(paused.at) < PAUSE_MS;
  } catch {
    return false;
  }
};
const pause = (count: number): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), count }));
  } catch {
    // Without storage it is gone until the next page load.
  }
};

interface IReminderCardProps {
  readonly items: readonly PendingReview[];
  readonly onReview: () => void;
  readonly onLater: () => void;
}

const ReminderCard = ({ items, onReview, onLater }: IReminderCardProps) => {
  const t = useTranslations('reviewRewards');
  const [first] = items;
  if (!first) return null;
  const count = items.length;
  return (
    <aside className="review-prompt" aria-label={t('sheetTitle')}>
      <span className="review-prompt-thumb">
        <ProductImage src={first.imageUrl} alt={first.productName} sizes="48px" className="object-contain" />
        {count > 1 ? <b>{count}</b> : null}
      </span>
      <span className="review-prompt-text">
        <strong>{t('promptTitle', { count })}</strong>
        <small>{t('promptBody', { points: REVIEW_WITH_MEDIA_POINTS * count })}</small>
      </span>
      <span className="review-prompt-actions">
        <button type="button" className="review-prompt-go" onClick={onReview}>
          {t('promptAction')}
        </button>
        <button type="button" className="review-prompt-later" onClick={onLater}>
          {t('promptLater')}
        </button>
      </span>
    </aside>
  );
};

/** Reminds a customer of the products they received and can review for points. */
export const ReviewReminder = () => {
  const pathname = usePathname();
  const { account } = useSession();
  const [pending, setPending] = useState<readonly PendingReview[]>([]);
  const [sheet, setSheet] = useState<{ readonly Sheet: typeof ReviewSheet }>();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const customerId = account?.role === 'USER' ? account.id : null;
  // What was reviewed in between is not asked for again.
  const isHidden = HIDDEN_ON.test(pathname);

  useEffect(() => {
    setPending([]);
    if (customerId === null || isHidden) return undefined;
    let isCurrent = true;
    const remind = async (): Promise<void> => {
      const found = await answerOf(visitorApi().GET('/api/v1/reviews/pending'));
      if (found.length === 0 || isPaused(found.length)) return;
      // Every page has this reminder; only who has something to review loads the form.
      const { ReviewSheet: Sheet } = await import('./review-sheet');
      if (!isCurrent) return;
      setSheet({ Sheet });
      setPending(found);
    };
    // Nobody misses a reminder.
    remind().catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [customerId, isHidden]);

  if (isHidden && !isSheetOpen) return null;
  return (
    <>
      {isHidden ? null : (
        <ReminderCard
          items={pending}
          onReview={() => {
            setIsSheetOpen(true);
          }}
          onLater={() => {
            pause(pending.length);
            setPending([]);
          }}
        />
      )}
      {isSheetOpen && sheet ? (
        <sheet.Sheet
          items={pending}
          onReviewed={(productId) => {
            setPending((current) => current.filter((item) => item.productId !== productId));
          }}
          onClose={() => {
            setIsSheetOpen(false);
          }}
        />
      ) : null}
    </>
  );
};
