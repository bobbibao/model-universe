'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import ProductImage from '@/components/ProductImage';
import { REVIEW_POINTS, type PendingReview } from '@/shared/review-rewards';
import ReviewForm from './ReviewForm';

interface ReviewRewardsSheetProps {
  items: PendingReview[];
  // Opens straight on this product's form (a review button on an order item).
  initialProductId?: number;
  onReviewed: (productId: number) => void;
  onClose: () => void;
}

// The received products waiting for a review, each worth points; picking one opens its review form in place.
export default function ReviewRewardsSheet({ items, initialProductId, onReviewed, onClose }: ReviewRewardsSheetProps) {
  const t = useTranslations('reviewRewards');
  const locale = useLocale();
  const [activeId, setActiveId] = useState<number | null>(
    initialProductId && items.some((item) => item.productId === initialProductId) ? initialProductId : null,
  );
  const active = items.find((item) => item.productId === activeId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="review-sheet-backdrop" onClick={onClose}>
      <div
        className="review-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-sheet-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="review-sheet-head">
          {active && items.length > 1 ? (
            <button type="button" className="review-sheet-back" onClick={() => setActiveId(null)}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M12 4l-6 6 6 6" />
              </svg>
              {t('back')}
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="review-sheet-close" onClick={onClose} aria-label={t('close')}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>

        {active ? (
          <div className="review-sheet-body" key="form">
            <div className="review-sheet-product">
              <span className="review-sheet-thumb">
                <ProductImage
                  src={active.imageUrl || undefined}
                  alt={active.productName}
                  sizes="56px"
                  className="object-contain"
                />
              </span>
              <span>
                <strong id="review-sheet-title">{active.productName}</strong>
                <small>{t('orderCode', { code: `MU${active.orderId}` })}</small>
              </span>
            </div>
            <ReviewForm
              variant="sheet"
              productId={active.productId}
              onSubmitted={() => {
                onReviewed(active.productId);
                setActiveId(null);
              }}
            />
          </div>
        ) : (
          <div className="review-sheet-body" key="list">
            <h2 id="review-sheet-title">{t('sheetTitle')}</h2>
            <p className="review-sheet-note">
              {t('sheetNote', { plain: REVIEW_POINTS.plain, media: REVIEW_POINTS.withMedia })}
            </p>
            {items.length === 0 ? (
              <p className="review-sheet-done">{t('done')}</p>
            ) : (
              <ul className="review-sheet-list">
                {items.map((item) => (
                  <li key={item.productId}>
                    <span className="review-sheet-thumb">
                      <ProductImage
                        src={item.imageUrl || undefined}
                        alt={item.productName}
                        sizes="56px"
                        className="object-contain"
                      />
                    </span>
                    <span className="review-sheet-name">
                      <strong>{item.productName}</strong>
                      {item.deliveredAt && (
                        <small>
                          {t('deliveredOn', {
                            date: new Date(item.deliveredAt).toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-GB'),
                          })}
                        </small>
                      )}
                    </span>
                    <button type="button" className="review-sheet-pick" onClick={() => setActiveId(item.productId)}>
                      {t('review')}
                      <span className="points-chip">
                        +{REVIEW_POINTS.plain}–{REVIEW_POINTS.withMedia}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
