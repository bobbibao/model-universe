'use client';

import { Rating } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import { type ProductReviews, STARS } from '../review';

export interface IRatingSummaryProps {
  readonly rating: number;
  readonly total: number;
  readonly counts: ProductReviews['ratingCounts'];
}

/** The rating of a model, and how many reviews gave how many stars. */
export const RatingSummary = ({ rating, total, counts }: IRatingSummaryProps) => {
  const t = useTranslations('reviews');
  const { locale } = useShopFormat();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="text-title-lg font-semibold text-navy-950 tabular-nums">
          {rating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
        </span>
        <div>
          <Rating value={rating} locale={locale} label={t('outOfFive', { rating })} />
          <p className="mt-1 text-sm text-muted">{t('count', { count: total })}</p>
        </div>
      </div>
      <ul className="space-y-1.5">
        {STARS.map((stars) => {
          const percent = Math.round((counts[stars] / total) * 100);
          return (
            <li key={stars} className="flex items-center gap-3 text-sm text-ink-muted">
              <span className="w-12 shrink-0">{t('stars', { count: stars })}</span>
              <span aria-hidden="true" className="h-2 grow overflow-hidden rounded-full bg-fill">
                <span className="block h-full rounded-full bg-gold" style={{ width: `${String(percent)}%` }} />
              </span>
              <span className="w-10 shrink-0 text-right tabular-nums">{percent}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
