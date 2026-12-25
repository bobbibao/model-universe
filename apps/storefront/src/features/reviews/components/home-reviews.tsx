import { SHOP_TIME_ZONE } from '@mu/ui';
import { PromoIcon } from '@/components/promo-icon';
import { isEnglish, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { type LatestReview, quickTagOf } from '../review';

const TAGS = 2;
const STARS = [1, 2, 3, 4, 5] as const;

const Star = ({ isOn }: { readonly isOn: boolean }) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className={isOn ? 'is-on' : ''}>
    <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z" />
  </svg>
);

const HomeReview = ({ locale, review }: { readonly locale: Locale; readonly review: LatestReview }) => {
  const t = textsFor(locale, 'reviews');
  const { rating, title, content, createdAt, tags, author, product } = review;
  // The longer of the two texts of the buyer.
  const words = content !== null && content.length >= title.length ? content : title;
  const day = new Date(createdAt).toLocaleDateString(isEnglish(locale) ? 'en-GB' : 'vi-VN', {
    ...{ day: 'numeric', month: 'numeric', year: 'numeric', timeZone: SHOP_TIME_ZONE },
  });
  return (
    <li className="home-review">
      <div className="home-review-top">
        <span className="home-review-stars" role="img" aria-label={t('outOfFive', { rating })}>
          {STARS.map((star) => (
            <Star key={star} isOn={star <= rating} />
          ))}
        </span>
        <time dateTime={createdAt}>{day}</time>
      </div>
      <blockquote>{words}</blockquote>
      {/* Also without tags: the cards of a wide screen share their rows. */}
      <p className="home-review-tags">
        {tags.slice(0, TAGS).map((tag) => {
          const key = quickTagOf(tag);
          return <span key={tag}>{key ? t(`tags.${key}`) : tag}</span>;
        })}
      </p>
      <Link href={`/san-pham/${product.slug}`} className="home-review-product">
        {product.imageUrl ? <img src={product.imageUrl} alt="" loading="lazy" width={48} height={48} /> : null}
        <span>
          <strong>{product.name}</strong>
          <small>
            {author} · {t('verified')}
          </small>
        </span>
      </Link>
    </li>
  );
};

export interface IHomeReviewsProps {
  readonly locale: Locale;
  readonly reviews: readonly LatestReview[];
}

/** The latest good reviews, rendered on the server so that search engines read them. */
export const HomeReviews = ({ locale, reviews }: IHomeReviewsProps) => {
  const t = textsFor(locale, 'reviews');
  if (reviews.length === 0) return null;
  return (
    <section className="mu-wrap home-reviews" aria-labelledby="home-reviews-title">
      <header className="product-rail-head">
        <div>
          <h2 id="home-reviews-title">{t('homeTitle')}</h2>
          <p>{t('homeText')}</p>
        </div>
        <Link href="/cua-hang?sort=rating" className="product-rail-more">
          {t('topRated')} <PromoIcon name="arrow" size={14} />
        </Link>
      </header>
      <ul className="home-reviews-list">
        {reviews.map((review) => (
          <HomeReview key={review.id} locale={locale} review={review} />
        ))}
      </ul>
    </section>
  );
};
