import { formatDate, Icon, Image, Rating } from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { type LatestReview, quickTagOf } from '../review';

const TAGS = 2;

export interface IHomeReviewsProps {
  readonly locale: Locale;
  readonly reviews: readonly LatestReview[];
}

/** The latest good reviews, rendered on the server so that search engines read them. */
export const HomeReviews = ({ locale, reviews }: IHomeReviewsProps) => {
  const t = textsFor(locale, 'reviews');
  if (reviews.length === 0) return null;
  return (
    <section className="mu-wrap pt-16" aria-labelledby="home-reviews-title">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="home-reviews-title" className="text-title-md font-semibold text-navy-950">
            {t('homeTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('homeText')}</p>
        </div>
        <Link
          href="/cua-hang?sort=rating"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
        >
          <span>{t('topRated')}</span>
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map(({ id, rating, title, content, createdAt, tags, author, product }) => {
          const words = content !== null && content.length >= title.length ? content : title;
          return (
            <li
              key={id}
              className="flex flex-col gap-3 rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <Rating value={rating} size="sm" locale={locale} label={t('outOfFive', { rating })} />
                <time dateTime={createdAt} className="text-xs text-muted">
                  {formatDate(createdAt, { locale })}
                </time>
              </div>
              <blockquote className="line-clamp-4 text-sm leading-relaxed wrap-anywhere text-ink">{words}</blockquote>
              {tags.length > 0 ? (
                <p className="text-xs leading-5 text-muted">
                  {tags
                    .slice(0, TAGS)
                    .map((tag) => {
                      const key = quickTagOf(tag);
                      return key ? t(`tags.${key}`) : tag;
                    })
                    .join(' · ')}
                </p>
              ) : null}
              <Link
                href={`/san-pham/${product.slug}`}
                className="group mt-auto flex items-center gap-3 border-t border-ivory-line pt-3 text-sm"
              >
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-control bg-paper">
                  <Image src={product.imageUrl} alt="" fit="contain" isFill sizes="48px" />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 font-semibold wrap-anywhere text-navy-950 group-hover:text-brand">
                    {product.name}
                  </span>
                  <span className="block text-muted">
                    {author} · {t('verified')}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
