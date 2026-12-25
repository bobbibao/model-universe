import { useTranslations } from 'next-intl';

const STAR = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z';
const PLACES = [1, 2, 3, 4, 5] as const;

export interface IRatingStarsProps {
  readonly rating: number;
  readonly size?: 'md' | 'sm';
}

/** Five stars, filled up to the rounded rating. */
export const RatingStars = ({ rating, size = 'md' }: IRatingStarsProps) => {
  const t = useTranslations('reviewForm');
  const dimension = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <span className="inline-flex items-center" role="img" aria-label={t('starsOutOf', { rating })}>
      {PLACES.map((place) => (
        <svg
          key={place}
          viewBox="0 0 20 20"
          aria-hidden="true"
          className={`${dimension} ${place <= Math.round(rating) ? 'fill-brand-hover' : 'fill-stroke dark:fill-store-card'}`}
        >
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
};
