'use client';

import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link, useRouter } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { MediaButtons, ProductReview } from '../components/product-review';
import { RatingStars } from '../components/rating-stars';
import { RatingSummary } from '../components/rating-summary';
import { type ProductReviews, type ReviewMedia, REVIEWS_PER_PAGE } from '../review';
import { ReviewFormIsland } from './review-form.island';
import { ReviewPreviewIsland } from './review-preview.island';

const PHOTOS = 8;
const SECTION_ID = 'reviews';

export interface IProductReviewsIslandProps {
  readonly productId: number;
  readonly rating: number;
  /** The latest ones, as the page was rendered with them. */
  readonly latest: ProductReviews;
}

/** Only decides whether the form is offered; the shop checks it again when a review comes. */
const useCanReview = (productId: number) => {
  const { account } = useSession();
  const [canReview, setCanReview] = useState(false);
  const memberId = account?.id;
  const ask = useCallback(async (): Promise<void> => {
    const params = { path: { productId } };
    const isOpen =
      memberId !== undefined &&
      (await answerOf(visitorApi().GET('/api/v1/reviews/eligibility/{productId}', { params })).then(
        (answer) => answer.canReview,
        () => false,
      ));
    setCanReview(isOpen);
  }, [memberId, productId]);

  useEffect(() => {
    void ask();
  }, [ask]);
  return { canReview, ask };
};

/** The pages after the first one, which came with the page. */
const useOlderReviews = (productId: number, latest: ProductReviews) => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [older, setOlder] = useState<readonly ProductReviews[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const nextPage = older.length + 2;

  const showMore = async (): Promise<void> => {
    setIsLoading(true);
    try {
      const params = { path: { productId }, query: { page: nextPage, perPage: REVIEWS_PER_PAGE } };
      const page = await answerOf(visitorApi().GET('/api/v1/products/{productId}/reviews', { params }));
      setOlder([...older, page]);
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsLoading(false);
    }
  };

  // Somebody may have written one in the meantime, which moves the others to later pages.
  const items = [latest, ...older].flatMap((page) => page.items);
  return {
    reviews: [...new Map(items.map((item) => [item.id, item])).values()],
    hasMore: (nextPage - 1) * REVIEWS_PER_PAGE < latest.total,
    isLoading,
    showMore,
    forget: () => {
      setOlder([]);
    },
  };
};

const NoReviews = ({ canReview }: { readonly canReview: boolean }) => {
  const t = useTranslations('catalog');
  const tRewards = useTranslations('reviewRewards');
  return (
    <div className="product-reviews-empty">
      <RatingStars rating={0} />
      <strong>{t('noProductReviews')}</strong>
      <p>{tRewards(canReview ? 'firstReview' : 'buyToReview', { points: REVIEW_WITH_MEDIA_POINTS })}</p>
    </div>
  );
};

/** What buyers say about a model; somebody who received it can add a review. */
export const ProductReviewsIsland = ({ productId, rating, latest }: IProductReviewsIslandProps) => {
  const t = useTranslations('catalog');
  const tRewards = useTranslations('reviewRewards');
  const tForm = useTranslations('reviewForm');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { status } = useSession();
  const { canReview, ask } = useCanReview(productId);
  const { reviews, hasMore, isLoading, showMore, forget } = useOlderReviews(productId, latest);
  const [isWriting, setIsWriting] = useState(false);
  const [shown, setShown] = useState<ReviewMedia>();
  const { total, ratingCounts } = latest;
  const photos = reviews.flatMap(({ media }) => media).slice(0, PHOTOS);

  // A link to the reviews, as in an e-mail, opens the form of who can write one.
  useEffect(() => {
    if (location.hash !== `#${SECTION_ID}`) return;
    if (canReview) setIsWriting(true);
    document.getElementById(SECTION_ID)?.scrollIntoView({ behavior: 'smooth' });
  }, [canReview]);

  return (
    <section id={SECTION_ID} className="product-reviews" aria-labelledby="product-reviews-title">
      <header className="product-reviews-head">
        <div>
          <h2 id="product-reviews-title">
            {t('reviews')}
            {total > 0 ? <span>{total}</span> : null}
          </h2>
          <p>{tForm('fromBuyers')}</p>
        </div>
        {canReview && !isWriting ? (
          <button
            type="button"
            className="mu-button product-reviews-write"
            onClick={() => {
              setIsWriting(true);
            }}
          >
            {tRewards('writeCta')}
            <span className="points-chip is-on-dark">
              +{REVIEW_POINTS}–{REVIEW_WITH_MEDIA_POINTS}
            </span>
          </button>
        ) : null}
      </header>

      {canReview && isWriting ? (
        <div className="product-reviews-form">
          <ReviewFormIsland
            productId={productId}
            onPosted={() => {
              setIsWriting(false);
              forget();
              void ask();
              router.refresh();
            }}
          />
        </div>
      ) : null}

      {total === 0 ? (
        <NoReviews canReview={canReview} />
      ) : (
        <div className="product-reviews-grid">
          <aside className="product-reviews-summary">
            <RatingSummary rating={rating} total={total} counts={ratingCounts} />
            {photos.length > 0 ? (
              <div className="product-reviews-photos">
                <small>{tRewards('buyerPhotos')}</small>
                <div>
                  <MediaButtons media={photos} onOpen={setShown} />
                </div>
              </div>
            ) : null}
            {status === 'guest' ? (
              <p className="product-reviews-hint">
                {tRewards('buyToReview', { points: REVIEW_WITH_MEDIA_POINTS })}{' '}
                <Link href="/auth/signin">{tRewards('signIn')}</Link>
              </p>
            ) : null}
          </aside>
          <div className="product-reviews-list">
            {reviews.map((review) => (
              <ProductReview key={review.id} review={review} onOpen={setShown} />
            ))}
            {hasMore ? (
              <button
                type="button"
                onClick={() => void showMore()}
                disabled={isLoading}
                className="mu-button-secondary self-start"
              >
                {isLoading ? tCommon('loading') : t('more')}
              </button>
            ) : null}
          </div>
        </div>
      )}
      {shown ? (
        <ReviewPreviewIsland
          media={shown}
          onClose={() => {
            setShown(undefined);
          }}
        />
      ) : null}
    </section>
  );
};
