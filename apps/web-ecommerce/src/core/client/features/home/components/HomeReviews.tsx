import Link from '@/i18n/navigation';
import PromoIcon from '@/components/PromoIcon';
import { productPath } from '@/shared/slug';
import type { PublicReview } from '@/shared/public-reviews';
import { reviewTagLabel } from '@/shared/review-tags';

const Star = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className={on ? 'is-on' : ''}>
    <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z" />
  </svg>
);

// Buyer voices on the home page: the newest 4 and 5 star reviews, each with the model it is about. Rendered on the
// server so the words and the links to the reviewed models are in the HTML search engines read.
const HomeReviews = ({ reviews, en }: { reviews: PublicReview[]; en: boolean }) => {
  if (!reviews.length) return null;
  const dateFormat = new Intl.DateTimeFormat(en ? 'en-GB' : 'vi-VN', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
  return (
    <section className="mu-wrap home-reviews" aria-labelledby="home-reviews-title">
      <header className="product-rail-head">
        <div>
          <h2 id="home-reviews-title">{en ? 'What buyers say' : 'Người mua nói gì'}</h2>
          <p>{en ? 'Reviews from customers who received their models.' : 'Đánh giá thật từ khách đã nhận hàng.'}</p>
        </div>
        <Link href="/cua-hang?sort=rating" className="product-rail-more">
          {en ? 'Top rated' : 'Đánh giá cao'} <PromoIcon name="arrow" size={14} />
        </Link>
      </header>
      <ul className="home-reviews-list">
        {reviews.map((review) => {
          // The fuller of the two texts the buyer wrote.
          const quote = (review.content?.length ?? 0) >= review.title.length ? review.content! : review.title;
          const href = productPath(review.product);
          return (
            <li key={review.id} className="home-review">
              <div className="home-review-top">
                <span
                  className="home-review-stars"
                  role="img"
                  aria-label={en ? `${review.rating} out of 5 stars` : `${review.rating} trên 5 sao`}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star key={star} on={star <= review.rating} />
                  ))}
                </span>
                <time dateTime={review.createdAt}>{dateFormat.format(new Date(review.createdAt))}</time>
              </div>
              <blockquote>{quote}</blockquote>
              {/* Always present (empty without tags): on desktop the cards share rows, so tags line up. */}
              <p className="home-review-tags">
                {review.tags.slice(0, 2).map((tag) => (
                  <span key={tag}>{reviewTagLabel(tag, en)}</span>
                ))}
              </p>
              <Link href={href} className="home-review-product">
                {review.product.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={review.product.imageUrl} alt="" loading="lazy" width={48} height={48} />
                )}
                <span>
                  <strong>{review.product.name}</strong>
                  <small>
                    {review.author} · {en ? 'Verified buyer' : 'Đã mua hàng'}
                  </small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default HomeReviews;
