'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import ProductImage from '@/components/ProductImage';
import { productPath } from '@/shared/slug';
import type { MyReview } from '@/shared/review-rewards';

const Stars = ({ rating }: { rating: number }) => (
  <span className="my-review-stars" role="img" aria-label={`${rating}/5`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <svg key={star} viewBox="0 0 20 20" aria-hidden="true" className={star <= rating ? 'is-on' : ''}>
        <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z" />
      </svg>
    ))}
  </span>
);

// "Đã đánh giá": the customer's own reviews, each with its model, stars, words, photos and the points it earned.
export default function MyReviews({ reviews }: { reviews: MyReview[] }) {
  const t = useTranslations('reviewRewards');
  const locale = useLocale();
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'vi-VN');
  if (!reviews.length) return <p className="purchases-empty-line">{t('noneYet')}</p>;
  return (
    <ul className="my-reviews">
      {reviews.map((review) => (
        <li key={review.id} className="my-review">
          <Link href={productPath({ id: review.productId, slug: review.productSlug })} className="my-review-product">
            <span className="my-review-thumb">
              <ProductImage src={review.imageUrl} alt={review.productName} sizes="56px" className="object-contain" />
            </span>
            <span>
              <strong>{review.productName}</strong>
              <small>{t('reviewedOn', { date: date(review.createdAt) })}</small>
            </span>
          </Link>
          <div className="my-review-body">
            <div className="my-review-top">
              <Stars rating={review.rating} />
              <span className="points-chip">{t('earned', { points: review.points })}</span>
            </div>
            <p>
              <b>{review.title}</b>
              {review.content ? ` · ${review.content}` : ''}
            </p>
            {review.media.length > 0 && (
              <div className="my-review-media">
                {review.media.slice(0, 4).map((item) =>
                  item.type === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={item.url} src={item.url} alt="" loading="lazy" />
                  ) : (
                    <video key={item.url} src={item.url} muted preload="metadata" />
                  ),
                )}
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
