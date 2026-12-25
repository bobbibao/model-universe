'use client';

import { useLocale, useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product-image';
import { Link } from '@/i18n/navigation';
import type { OwnReview } from '../utils/review';
import { reviewDay } from '../utils/review-day';

const PLACES = [1, 2, 3, 4, 5] as const;
const SHOWN_MEDIA = 4;

const Stars = ({ rating }: { readonly rating: number }) => (
  <span className="my-review-stars" role="img" aria-label={`${String(rating)}/5`}>
    {PLACES.map((place) => (
      <svg key={place} viewBox="0 0 20 20" aria-hidden="true" className={place <= rating ? 'is-on' : ''}>
        <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z" />
      </svg>
    ))}
  </span>
);

const Media = ({ media }: Pick<OwnReview, 'media'>) => (
  <div className="my-review-media">
    {media
      .slice(0, SHOWN_MEDIA)
      .map(({ type, url }) =>
        type === 'image' ? (
          <img key={url} src={url} alt="" loading="lazy" />
        ) : (
          <video key={url} src={url} muted preload="metadata" />
        ),
      )}
  </div>
);

/** The reviews the customer wrote, each with its product and the points it earned. */
export const MyReviews = ({ reviews }: { readonly reviews: readonly OwnReview[] }) => {
  const t = useTranslations('reviewRewards');
  const locale = useLocale();
  if (reviews.length === 0) return <p className="purchases-empty-line">{t('noneYet')}</p>;
  return (
    <ul className="my-reviews">
      {reviews.map(({ id, productSlug, productName, imageUrl, createdAt, rating, points, title, content, media }) => (
        <li key={id} className="my-review">
          <Link href={`/san-pham/${productSlug}`} className="my-review-product">
            <span className="my-review-thumb">
              <ProductImage src={imageUrl} alt={productName} sizes="56px" className="object-contain" />
            </span>
            <span>
              <strong>{productName}</strong>
              <small>{t('reviewedOn', { date: reviewDay(createdAt, locale) })}</small>
            </span>
          </Link>
          <div className="my-review-body">
            <div className="my-review-top">
              <Stars rating={rating} />
              <span className="points-chip">{t('earned', { points })}</span>
            </div>
            <p>
              <b>{title}</b>
              {content ? ` · ${content}` : ''}
            </p>
            {media.length > 0 && <Media media={media} />}
          </div>
        </li>
      ))}
    </ul>
  );
};
