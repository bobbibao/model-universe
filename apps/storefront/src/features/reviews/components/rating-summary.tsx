'use client';

import { useTranslations } from 'next-intl';
import { type ProductReviews, STARS } from '../utils/review';
import { RatingStars } from './rating-stars';

export interface IRatingSummaryProps {
  readonly rating: number;
  readonly total: number;
  readonly counts: ProductReviews['ratingCounts'];
}

/** The rating of a model, and how many reviews gave how many stars. */
export const RatingSummary = ({ rating, total, counts }: IRatingSummaryProps) => {
  const t = useTranslations('catalog');
  return (
    <>
      <div className="product-reviews-score">
        <strong>{rating.toFixed(1)}</strong>
        <span>
          <RatingStars rating={rating} />
          <small>{t('reviewCount', { count: total })}</small>
        </span>
      </div>
      <ul className="product-reviews-bars">
        {STARS.map((stars) => {
          const percent = Math.round((counts[stars] / total) * 100);
          return (
            <li key={stars}>
              <span>{t('stars', { count: stars })}</span>
              <span className="product-reviews-bar">
                <i style={{ width: `${String(percent)}%` }} />
              </span>
              <span>{percent}%</span>
            </li>
          );
        })}
      </ul>
    </>
  );
};
