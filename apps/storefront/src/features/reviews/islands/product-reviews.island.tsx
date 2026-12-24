'use client';

import { Avatar, Button, Icon, Rating } from '@mu/ui';
import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { RatingSummary } from '../components/rating-summary';
import { ReviewTags } from '../components/review-tags';
import { type ProductReview, type ProductReviews, REVIEWS_PER_PAGE } from '../review';
import { type IReviewedProduct, ReviewDialogIsland } from './review-form.island';
import { ReviewMediaIsland } from './review-media.island';

const PHOTOS = 8;

interface IReviewProps {
  readonly review: ProductReview;
  readonly productName: string;
}

const Review = ({ review, productName }: IReviewProps) => {
  const t = useTranslations('reviews');
  const { date, locale } = useShopFormat();
  const { author, authorAvatar, location, createdAt, rating, title, content, tags, media } = review;
  return (
    <li className="space-y-3 border-b border-ivory-line py-6 first:pt-0 last:border-b-0">
      <div className="flex items-start gap-3">
        <Avatar name={author} src={authorAvatar} />
        <div className="min-w-0 grow text-sm">
          <p className="font-semibold text-navy-950">{author}</p>
          <p className="flex items-center gap-1 text-success">
            <Icon name="check" size={14} />
            {t('verified')}
          </p>
          <p className="text-muted">{[location, date(createdAt)].filter(Boolean).join(' · ')}</p>
        </div>
        <Rating value={rating} size="sm" locale={locale} label={t('outOfFive', { rating })} />
      </div>
      <h3 className="font-semibold wrap-anywhere text-ink">{title}</h3>
      <ReviewTags tags={tags} />
      {content === null ? null : (
        <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-ink-muted">{content}</p>
      )}
      <ReviewMediaIsland media={media} productName={productName} />
    </li>
  );
};

export interface IProductReviewsIslandProps {
  readonly product: IReviewedProduct;
  readonly rating: number;
  /** The latest ones, as the page was rendered with them. */
  readonly latest: ProductReviews;
}

/** What buyers say about a model; somebody who received it can add a review. */
export const ProductReviewsIsland = ({ product, rating, latest }: IProductReviewsIslandProps) => {
  const t = useTranslations('reviews');
  const router = useRouter();
  const pathname = usePathname();
  const { account, status } = useSession();
  const problemText = useAccountProblem();
  const [older, setOlder] = useState<readonly ProductReviews[]>([]);
  const [canReview, setCanReview] = useState(false);
  const [isWriting, setIsWriting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { productId, productName } = product;
  const { total, ratingCounts } = latest;
  const memberId = account?.id;

  const askWhetherOpen = useCallback(async (): Promise<void> => {
    if (memberId === undefined) {
      setCanReview(false);
      return;
    }
    const path = { productId };
    // Only decides whether the button shows; the shop checks it again when a review comes.
    const isOpen = await answerOf(
      visitorApi().GET('/api/v1/reviews/eligibility/{productId}', { params: { path } }),
    ).then(
      ({ canReview: isAllowed }) => isAllowed,
      () => false,
    );
    setCanReview(isOpen);
  }, [memberId, productId]);

  useEffect(() => {
    void askWhetherOpen();
  }, [askWhetherOpen]);

  // Somebody may have written one in the meantime, which moves the others to later pages.
  const reviews = [
    ...new Map([latest, ...older].flatMap(({ items }) => items).map((item) => [item.id, item])).values(),
  ];
  const nextPage = older.length + 2;
  const hasMore = (nextPage - 1) * REVIEWS_PER_PAGE < total;
  const photos = reviews.flatMap(({ media }) => media).slice(0, PHOTOS);
  const isEmpty = total === 0;

  const showMore = async (): Promise<void> => {
    setProblem(undefined);
    setIsLoading(true);
    try {
      const page = await answerOf(
        visitorApi().GET('/api/v1/products/{productId}/reviews', {
          params: { path: { productId }, query: { page: nextPage, perPage: REVIEWS_PER_PAGE } },
        }),
      );
      setOlder([...older, page]);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-title"
      className="mt-12 scroll-mt-28 rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm lg:p-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews-title" className="text-title-md font-semibold text-navy-950">
            {t('title')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('intro')}</p>
        </div>
        {canReview ? (
          <Button
            type="button"
            onClick={() => {
              setIsWriting(true);
            }}
          >
            <Icon name="star" size={16} />
            {t('write')}
          </Button>
        ) : null}
      </div>

      {isEmpty ? (
        <p className="text-sm leading-6 text-ink">
          {t('none')} {canReview ? t('beFirst', { points: REVIEW_WITH_MEDIA_POINTS }) : null}
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-6">
            <RatingSummary rating={rating} total={total} counts={ratingCounts} />
            {photos.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink">{t('photos')}</h3>
                <ReviewMediaIsland media={photos} productName={productName} />
              </div>
            ) : null}
          </div>
          <div>
            <ul>
              {reviews.map((review) => (
                <Review key={review.id} review={review} productName={productName} />
              ))}
            </ul>
            {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
            {hasMore ? (
              <Button type="button" variant="secondary" isLoading={isLoading} onClick={() => void showMore()}>
                {t('more')}
              </Button>
            ) : null}
          </div>
        </div>
      )}
      {canReview ? null : (
        <p className="mt-6 text-sm leading-6 text-muted">
          {t('whoCan', { plain: REVIEW_POINTS, media: REVIEW_WITH_MEDIA_POINTS })}{' '}
          {status === 'guest' ? (
            <Link
              href={signInPath(pathname)}
              className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline"
            >
              {t('signIn')}
            </Link>
          ) : null}
        </p>
      )}

      <ReviewDialogIsland
        product={isWriting ? product : undefined}
        onClose={() => {
          setIsWriting(false);
        }}
        onPosted={() => {
          setOlder([]);
          void askWhetherOpen();
          router.refresh();
        }}
      />
    </section>
  );
};
