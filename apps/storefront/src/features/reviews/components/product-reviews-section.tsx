'use client';

import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';
import { signInPath } from '@/features/session/utils/return-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';
import { MediaButtons, ProductReview } from './product-review';
import { RatingStars } from './rating-stars';
import { RatingSummary } from './rating-summary';
import { type ProductReviews, type ReviewMedia, REVIEWS_PER_PAGE } from '../utils/review';
import { hasReviewDraft } from '../utils/review-draft';
import type { ReviewForm } from './review-form';

const ReviewPreview = dynamic(() => import('./review-preview').then((panel) => panel.ReviewPreview), { ssr: false });

const PHOTOS = 8;
const SECTION_ID = 'reviews';

export interface IProductReviewsSectionProps {
  readonly productId: number;
  readonly rating: number;
  /** The latest ones, as the page was rendered with them. */
  readonly latest: ProductReviews;
}

/** Only decides whether the form is offered; loads the form only for an eligible buyer. */
const useCanReview = (productId: number, isWriting: boolean) => {
  const { account } = useSession();
  const problemText = useAccountProblem();
  const [form, setForm] = useState<{ readonly Form: typeof ReviewForm }>();
  const [eligibilityError, setEligibilityError] = useState<string>();
  const latestCall = useRef(0);
  const isWritingRef = useRef(isWriting);
  const memberId = account?.id;

  useEffect(() => {
    isWritingRef.current = isWriting;
  }, [isWriting]);

  const ask = useCallback(async (): Promise<void> => {
    latestCall.current += 1;
    const call = latestCall.current;
    if (memberId === undefined) {
      setEligibilityError(undefined);
      // Keep the form open if the session expired while the customer was submitting, so typed text is not lost.
      if (!isWritingRef.current) setForm(undefined);
      return;
    }
    const params = { path: { productId } };
    try {
      const { canReview: isOpen } = await answerOf(
        visitorApi().GET('/api/v1/reviews/eligibility/{productId}', { params }),
      );
      if (latestCall.current !== call) return;
      setEligibilityError(undefined);
      if (!isOpen) {
        setForm(undefined);
        return;
      }
      const { ReviewForm: Form } = await import('./review-form');
      if (latestCall.current === call) setForm({ Form });
    } catch (caught) {
      if (latestCall.current !== call) return;
      const message = problemText(caught);
      if (caught instanceof ApiProblem && caught.isSignedOut) {
        setEligibilityError(undefined);
        if (!isWritingRef.current) setForm(undefined);
        return;
      }
      // Retain any open form during transient failures and expose a retryable error.
      setEligibilityError(message);
    }
  }, [memberId, productId, problemText]);

  useEffect(() => {
    void ask();
  }, [ask]);
  return { canReview: form !== undefined, ReviewFormComponent: form?.Form, eligibilityError, ask };
};

/** The pages after the first one, which came with the page. */
const useOlderReviews = (productId: number, latest: ProductReviews) => {
  const tSaved = useTranslations('saved');
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();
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
      const isSignedOut = error instanceof ApiProblem && error.isSignedOut;
      notify({
        tone: 'danger',
        title: problemText(error),
        ...(isSignedOut
          ? {
              action: {
                label: tSaved('signIn'),
                onClick: () => {
                  router.push(signInPath(`${pathname}${globalThis.location.search}`));
                },
              },
            }
          : {}),
      });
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
export const ProductReviewsSection = ({ productId, rating, latest }: IProductReviewsSectionProps) => {
  const t = useTranslations('catalog');
  const tRewards = useTranslations('reviewRewards');
  const tForm = useTranslations('reviewForm');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { account, status } = useSession();
  const [isWriting, setIsWriting] = useState(false);
  const [ownerId, setOwnerId] = useState<number | undefined>(account?.id);
  const { canReview, ReviewFormComponent, eligibilityError, ask } = useCanReview(productId, isWriting);
  const { reviews, hasMore, isLoading, showMore, forget } = useOlderReviews(productId, latest);
  const [shown, setShown] = useState<ReviewMedia>();
  const { total, ratingCounts } = latest;
  const photos = reviews.flatMap(({ media }) => media).slice(0, PHOTOS);

  useEffect(() => {
    if (account?.id !== undefined) setOwnerId(account.id);
  }, [account?.id]);

  // A link to the reviews, as in an e-mail or after signing in, opens the form of who can write one.
  useEffect(() => {
    const isHashTarget = location.hash === `#${SECTION_ID}`;
    const hasSavedDraft = account !== null && hasReviewDraft(account.id, productId);
    if (canReview && (isHashTarget || hasSavedDraft)) setIsWriting(true);
    if (isHashTarget) document.getElementById(SECTION_ID)?.scrollIntoView({ behavior: 'smooth' });
  }, [account, canReview, productId]);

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

      {eligibilityError !== undefined ? (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <p>{eligibilityError}</p>
          <button
            type="button"
            className="mu-button-secondary max-[640px]:min-h-11"
            onClick={() => {
              void ask();
            }}
          >
            {tCommon('retry')}
          </button>
        </div>
      ) : null}

      {ReviewFormComponent && isWriting ? (
        <div className="product-reviews-form">
          <ReviewFormComponent
            key={ownerId ?? 'review'}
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
        <ReviewPreview
          media={shown}
          onClose={() => {
            setShown(undefined);
          }}
        />
      ) : null}
    </section>
  );
};
