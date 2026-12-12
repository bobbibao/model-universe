'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import ProductImage from '@/components/ProductImage';
import ReviewApi from '@/core/client/api/Review';
import useCustomerActionRefresh from '@/hooks/useCustomerActionRefresh';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import { REVIEW_POINTS, type PendingReview } from '@/shared/review-rewards';
import ReviewRewardsSheet from './ReviewRewardsSheet';

// Dismissing hides the card for three days, or until another received product is waiting.
const DISMISS_KEY = 'mu:review-prompt';
const DISMISS_MS = 3 * 24 * 60 * 60 * 1000;
// Pages with their own review entry or a bottom bar of their own.
const HIDDEN_ON = [/\/san-pham\//, /\/shop\/product\//, /\/checkout/, /\/cart/, /\/auth\//];

const dismissed = (count: number) => {
  try {
    const saved = JSON.parse(localStorage.getItem(DISMISS_KEY) || 'null') as { at: number; count: number } | null;
    return !!saved && saved.count >= count && Date.now() - saved.at < DISMISS_MS;
  } catch {
    return false;
  }
};

// After a delivery, a small card invites the customer to review what they received for points.
export default function ReviewPrompt() {
  const t = useTranslations('reviewRewards');
  const pathname = usePathname();
  const { user } = useCurrentUser();
  const [items, setItems] = useState<PendingReview[]>([]);
  const [hidden, setHidden] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user || user.role === 'ADMIN') {
      setItems([]);
      return;
    }
    const pending = await ReviewApi.getPending();
    setItems(pending);
    setHidden(pending.length === 0 || dismissed(pending.length));
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);
  useCustomerActionRefresh('review', load);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, JSON.stringify({ at: Date.now(), count: items.length }));
    setHidden(true);
  };

  const onPage = !HIDDEN_ON.some((pattern) => pattern.test(pathname));
  const first = items[0];

  return (
    <>
      {!hidden && onPage && first && !sheetOpen && (
        <aside className="review-prompt" aria-label={t('sheetTitle')}>
          <span className="review-prompt-thumb">
            <ProductImage
              src={first.imageUrl || undefined}
              alt={first.productName}
              sizes="48px"
              className="object-contain"
            />
            {items.length > 1 && <b>{items.length}</b>}
          </span>
          <span className="review-prompt-text">
            <strong>{t('promptTitle', { count: items.length })}</strong>
            <small>{t('promptBody', { points: REVIEW_POINTS.withMedia * items.length })}</small>
          </span>
          <span className="review-prompt-actions">
            <button type="button" className="review-prompt-go" onClick={() => setSheetOpen(true)}>
              {t('promptAction')}
            </button>
            <button type="button" className="review-prompt-later" onClick={dismiss}>
              {t('promptLater')}
            </button>
          </span>
        </aside>
      )}
      {sheetOpen && (
        <ReviewRewardsSheet
          items={items}
          onReviewed={(productId) => setItems((current) => current.filter((item) => item.productId !== productId))}
          onClose={() => {
            setSheetOpen(false);
            if (items.length === 0) setHidden(true);
          }}
        />
      )}
    </>
  );
}
