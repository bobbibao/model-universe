'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import useCustomerActionRefresh from '@/hooks/useCustomerActionRefresh';
import ProductApi from '@/core/client/api/Product';
import ReviewApi from '@/core/client/api/Review';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import UserAvatar from '@/components/UserAvatar';
import Link from '@/i18n/navigation';
import type { Pagination } from '@/shared/types/pagination';
import type { RatingDistribution, Review, ReviewMediaItem } from '@/shared/types/product';
import { REVIEW_POINTS } from '@/shared/review-rewards';
import { reviewTagLabel } from '@/shared/review-tags';
import RatingStars from './RatingStars';
import ReviewForm from './ReviewForm';

const REVIEWS_PER_PAGE = 5;

interface ProductReviewsProps {
  productId: number;
  rating: number;
  reviewCount: number;
  distribution: RatingDistribution;
  onReviewSubmitted: () => void;
}

// Buyer reviews: the summary and the photos buyers posted beside the reviews, the review form for an eligible buyer.
const ProductReviews = ({ productId, rating, reviewCount, distribution, onReviewSubmitted }: ProductReviewsProps) => {
  const t = useTranslations('catalog');
  const rr = useTranslations('reviewRewards');
  const rf = useTranslations('reviewForm');
  const common = useTranslations('common');
  const locale = useLocale();
  const { user } = useCurrentUser();
  const [canReview, setCanReview] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pagination, setPagination] = useState<Pagination>();
  const [loading, setLoading] = useState(false);
  const [activeMedia, setActiveMedia] = useState<ReviewMediaItem | null>(null);
  const closePreviewRef = useRef<HTMLButtonElement>(null);
  const mediaLabel = (item: ReviewMediaItem, index: number) =>
    rr('openBuyerMedia', {
      kind: (item.type === 'video' ? rr('buyerVideo') : rr('buyerPhoto')).toLowerCase(),
      index: index + 1,
    });

  // The preview closes with Escape and opens with its close button focused, so keyboard users can leave it.
  useEffect(() => {
    if (!activeMedia) return;
    const opener = document.activeElement as HTMLElement | null;
    closePreviewRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveMedia(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [activeMedia]);

  const loadPage = useCallback(
    async (page: number) => {
      setLoading(true);
      const result = await ProductApi.getReviews(productId, page, REVIEWS_PER_PAGE);
      if (result) {
        setReviews((current) => (page === 1 ? result.data : [...current, ...result.data]));
        setPagination(result.pagination);
      }
      setLoading(false);
    },
    [productId],
  );

  useEffect(() => {
    loadPage(1);
  }, [loadPage]);

  // Only customers with a delivered order of this product who have not reviewed it yet see the form.
  useEffect(() => {
    if (!user) {
      setCanReview(false);
      return;
    }
    ReviewApi.getEligibility(productId).then((result) => setCanReview(!!result?.canReview));
  }, [user, productId]);

  // The photo/video preview closes with Escape, like the other dialogs in the shop.
  useEffect(() => {
    if (!activeMedia) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveMedia(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMedia]);

  // A link to #reviews (order history, emails) lands here once the section exists, with the form open.
  useEffect(() => {
    if (window.location.hash !== '#reviews') return;
    if (canReview) setFormOpen(true);
    const timer = setTimeout(() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' }), 150);
    return () => clearTimeout(timer);
  }, [canReview]);

  const handleSubmitted = () => {
    setCanReview(false);
    setFormOpen(false);
    loadPage(1);
    onReviewSubmitted();
  };
  useCustomerActionRefresh('review', handleSubmitted);

  const photos = reviews.flatMap((review) => review.media || []).slice(0, 8);
  const dateFormat = locale === 'vi' ? 'vi-VN' : 'en-GB';

  return (
    <section id="reviews" className="product-reviews" aria-labelledby="product-reviews-title">
      <header className="product-reviews-head">
        <div>
          <h2 id="product-reviews-title">
            {t('reviews')}
            {reviewCount > 0 && <span>{reviewCount}</span>}
          </h2>
          <p>{rf('fromBuyers')}</p>
        </div>
        {canReview && !formOpen && (
          <button type="button" className="mu-button product-reviews-write" onClick={() => setFormOpen(true)}>
            {rr('writeCta')}
            <span className="points-chip is-on-dark">+{REVIEW_POINTS.plain}–{REVIEW_POINTS.withMedia}</span>
          </button>
        )}
      </header>

      {canReview && formOpen && (
        <div className="product-reviews-form">
          <ReviewForm productId={productId} onSubmitted={handleSubmitted} />
        </div>
      )}

      {reviewCount === 0 ? (
        <div className="product-reviews-empty">
          <RatingStars rating={0} />
          <strong>{t('noProductReviews')}</strong>
          <p>
            {canReview
              ? rr('firstReview', { points: REVIEW_POINTS.withMedia })
              : rr('buyToReview', { points: REVIEW_POINTS.withMedia })}
          </p>
        </div>
      ) : (
        <div className="product-reviews-grid">
          <aside className="product-reviews-summary">
            <div className="product-reviews-score">
              <strong>{rating.toFixed(1)}</strong>
              <span>
                <RatingStars rating={rating} />
                <small>{t('reviewCount', { count: reviewCount })}</small>
              </span>
            </div>
            <ul className="product-reviews-bars">
              {(['5', '4', '3', '2', '1'] as const).map((star) => {
                const percent = reviewCount > 0 ? Math.round((distribution[star] / reviewCount) * 100) : 0;
                return (
                  <li key={star}>
                    <span>{t('stars', { count: Number(star) })}</span>
                    <span className="product-reviews-bar">
                      <i style={{ width: `${percent}%` }} />
                    </span>
                    <span>{percent}%</span>
                  </li>
                );
              })}
            </ul>
            {photos.length > 0 && (
              <div className="product-reviews-photos">
                <small>{rr('buyerPhotos')}</small>
                <div>
                  {photos.map((item, index) => (
                    <button
                      key={`${item.url}-${index}`}
                      type="button"
                      onClick={() => setActiveMedia(item)}
                      aria-label={mediaLabel(item, index)}
                    >
                      {item.type === 'video' ? (
                        <video src={item.url} preload="metadata" muted />
                      ) : (
                        <img src={item.url} alt="" loading="lazy" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!canReview && !user && (
              <p className="product-reviews-hint">
                {rr('buyToReview', { points: REVIEW_POINTS.withMedia })}{' '}
                <Link href="/auth/signin">{rr('signIn')}</Link>
              </p>
            )}
          </aside>

          <div className="product-reviews-list">
            {reviews.map((review) => (
              <article key={review.id} className="product-review">
                <header>
                  <UserAvatar user={{ firstName: review.author, lastName: '', avatar: review.authorAvatar }} size={40} />
                  <span className="product-review-who">
                    <strong>{review.author}</strong>
                    <small>
                      <span className="product-review-verified">
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M5 10.5l3.2 3L15 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {rf('verified')}
                      </span>
                      {review.location ? ` · ${review.location}` : ''} ·{' '}
                      {new Date(review.createdAt).toLocaleDateString(dateFormat)}
                    </small>
                  </span>
                  <RatingStars rating={review.rating} size="sm" />
                </header>

                <h3>{review.title}</h3>

                {review.tags && review.tags.length > 0 && (
                  <ul className="product-review-tags">
                    {review.tags.map((tag, tagIdx) => (
                      <li key={`${tag}-${tagIdx}`}>{reviewTagLabel(tag, locale === 'en')}</li>
                    ))}
                  </ul>
                )}

                {review.content && <p className="product-review-text">{review.content}</p>}

                {review.media && review.media.length > 0 && (
                  <div className="product-review-media">
                    {review.media.map((item, mediaIdx) => (
                      <button
                        key={mediaIdx}
                        type="button"
                        onClick={() => setActiveMedia(item)}
                        aria-label={mediaLabel(item, mediaIdx)}
                      >
                        {item.type === 'video' ? (
                          <>
                            <video src={item.url} preload="metadata" muted />
                            <span className="product-review-play" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l11-7z" />
                              </svg>
                            </span>
                          </>
                        ) : (
                          <img src={item.url} alt="" loading="lazy" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}

            {pagination?.hasNextPage && (
              <button
                type="button"
                onClick={() => loadPage(pagination.page + 1)}
                disabled={loading}
                className="mu-button-secondary self-start"
              >
                {loading ? common('loading') : t('more')}
              </button>
            )}
          </div>
        </div>
      )}

      {activeMedia && (
        <div
          className="fixed inset-0 z-99999 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={rr('previewTitle')}
          onClick={() => setActiveMedia(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-xl bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveMedia(null)}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 max-[640px]:h-11 max-[640px]:w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur hover:bg-black/90 focus:outline-none"
              aria-label={rr('close')}
              ref={closePreviewRef}
            >
              ✕
            </button>
            {activeMedia.type === 'video' ? (
              <video src={activeMedia.url} controls autoPlay className="max-h-[85vh] max-w-[85vw] rounded-xl" />
            ) : (
              <img
                src={activeMedia.url}
                alt={rr('buyerPhoto')}
                className="max-h-[85vh] max-w-[85vw] rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default ProductReviews;
