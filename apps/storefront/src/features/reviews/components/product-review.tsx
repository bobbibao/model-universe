import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { type ProductReview as Review, quickTagOf, type ReviewMedia } from '../utils/review';
import { reviewDay } from '../utils/review-day';
import { RatingStars } from './rating-stars';

const AVATAR_PX = 40;

export interface IMediaButtonsProps {
  readonly media: readonly ReviewMedia[];
  readonly hasPlayMark?: boolean;
  readonly onOpen: (media: ReviewMedia) => void;
}

/** The photos and videos of buyers, small; one opens large. */
export const MediaButtons = ({ media, hasPlayMark = false, onOpen }: IMediaButtonsProps) => {
  const t = useTranslations('reviewRewards');
  return media.map((item, index) => {
    const isVideo = item.type === 'video';
    const kind = t(isVideo ? 'buyerVideo' : 'buyerPhoto').toLowerCase();
    return (
      <button
        key={`${item.url}-${String(index)}`}
        type="button"
        onClick={() => {
          onOpen(item);
        }}
        aria-label={t('openBuyerMedia', { kind, index: index + 1 })}
      >
        {isVideo ? <video src={item.url} preload="metadata" muted /> : <img src={item.url} alt="" loading="lazy" />}
        {isVideo && hasPlayMark ? (
          <span className="product-review-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        ) : null}
      </button>
    );
  });
};

const Avatar = ({ name, src }: { readonly name: string; readonly src: string | null }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = src?.trim() ?? '';
  if (cleanSrc !== '' && failedSrc !== cleanSrc) {
    return (
      <img
        src={cleanSrc}
        alt=""
        width={AVATAR_PX}
        height={AVATAR_PX}
        className="rounded-full object-cover"
        onError={() => {
          setFailedSrc(cleanSrc);
        }}
      />
    );
  }
  return (
    <span
      style={{ width: AVATAR_PX, height: AVATAR_PX }}
      className="flex items-center justify-center rounded-full bg-brand text-sm font-bold text-brand-ink"
    >
      {name.charAt(0).toUpperCase() || '?'}
    </span>
  );
};

export interface IProductReviewProps {
  readonly review: Review;
  readonly onOpen: (media: ReviewMedia) => void;
}

/** A quick tag is shown in the language of the page; other words stay as they were written. */
export const ProductReview = ({ review, onOpen }: IProductReviewProps) => {
  const t = useTranslations('reviewForm');
  const locale = useLocale();
  const { author, authorAvatar, location, createdAt, rating, title, content, tags, media } = review;
  const labelOf = (words: string): string => {
    const key = quickTagOf(words);
    return key ? t(`tags.${key}`) : words;
  };
  return (
    <article className="product-review">
      <header>
        <Avatar name={author} src={authorAvatar} />
        <span className="product-review-who">
          <strong>{author}</strong>
          <small>
            <span className="product-review-verified">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 10.5l3.2 3L15 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t('verified')}
            </span>
            {location ? ` · ${location}` : ''} · {reviewDay(createdAt, locale)}
          </small>
        </span>
        <RatingStars rating={rating} size="sm" />
      </header>
      <h3>{title}</h3>
      {tags.length > 0 ? (
        <ul className="product-review-tags">
          {[...new Set(tags)].map((words) => (
            <li key={words}>{labelOf(words)}</li>
          ))}
        </ul>
      ) : null}
      {content ? <p className="product-review-text">{content}</p> : null}
      {media.length > 0 ? (
        <div className="product-review-media">
          <MediaButtons media={media} hasPlayMark onOpen={onOpen} />
        </div>
      ) : null}
    </article>
  );
};
