'use client';

import { Badge, Button, EmptyState, Image, Rating, Skeleton } from '@mu/ui';
import { REVIEW_POINTS, REVIEW_WINDOW_DAYS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useShownProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import type { OwnReview, PendingReview } from '../review';
import type { useOwnReviews } from '../use-own-reviews';
import { ReviewDialogIsland } from './review-sheet.island';
import { ReviewMediaIsland } from './review-media.island';

const Picture = ({ src }: { readonly src: string }) => (
  <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
    <Image src={src} alt="" fit="contain" isFill sizes="64px" className="p-1" />
  </span>
);

interface IPendingProps {
  readonly item: PendingReview;
  readonly onReview: () => void;
}

const Pending = ({ item, onReview }: IPendingProps) => {
  const t = useTranslations('reviews');
  const { date } = useShopFormat();
  const { productName, imageUrl, deliveredAt, reviewBy } = item;
  return (
    <li className="flex flex-wrap items-center gap-3 py-4 text-sm first:pt-0 last:pb-0">
      <Picture src={imageUrl} />
      <div className="min-w-0 grow basis-40">
        <p className="font-semibold wrap-anywhere text-navy-950">{productName}</p>
        {deliveredAt === null ? null : <p className="text-muted">{t('deliveredOn', { date: date(deliveredAt) })}</p>}
        {reviewBy === null ? null : <p className="text-muted">{t('reviewBy', { date: date(reviewBy) })}</p>}
      </div>
      <Button type="button" aria-label={t('reviewOf', { name: productName })} onClick={onReview}>
        {t('review')}
      </Button>
    </li>
  );
};

const Posted = ({ review }: { readonly review: OwnReview }) => {
  const t = useTranslations('reviews');
  const { date, locale } = useShopFormat();
  const { productName, productSlug, imageUrl, createdAt, rating, title, content, media, points } = review;
  return (
    <li className="flex gap-3 py-5 text-sm first:pt-0 last:pb-0">
      <Picture src={imageUrl} />
      <div className="min-w-0 grow space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/san-pham/${productSlug}#reviews`}
              className="font-semibold wrap-anywhere text-navy-950 hover:underline"
            >
              {productName}
            </Link>
            <p className="text-muted">{t('reviewedOn', { date: date(createdAt) })}</p>
          </div>
          <Badge tone="brand" appearance="soft">
            {t('points', { points })}
          </Badge>
        </div>
        <Rating value={rating} size="sm" locale={locale} label={t('outOfFive', { rating })} />
        <p className="font-medium wrap-anywhere text-ink">{title}</p>
        {content === null ? null : (
          <p className="leading-relaxed wrap-anywhere whitespace-pre-line text-ink-muted">{content}</p>
        )}
        <ReviewMediaIsland media={media} productName={productName} />
      </div>
    </li>
  );
};

export type IOwnReviewsIslandProps = ReturnType<typeof useOwnReviews>;

/** What the customer received and can review, and the reviews they wrote. */
export const OwnReviewsIsland = ({ reviews, error, reload }: IOwnReviewsIslandProps) => {
  const t = useTranslations('reviews');
  const problem = useShownProblem(error);
  const [chosen, setChosen] = useState<PendingReview>();

  if (!reviews)
    return problem === undefined ? (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-44 rounded-panel" />
      </div>
    ) : (
      <Notice tone="danger">
        <p>{problem}</p>
        <button type="button" onClick={() => void reload()} className="min-h-11 cursor-pointer font-semibold underline">
          {t('retry')}
        </button>
      </Notice>
    );

  const { pending, posted } = reviews;
  return (
    <div className="space-y-5">
      <SectionCard title={t('pendingTitle')}>
        <p className="mb-4 text-sm leading-6 text-muted">
          {t('pendingNote', { days: REVIEW_WINDOW_DAYS, plain: REVIEW_POINTS, media: REVIEW_WITH_MEDIA_POINTS })}
        </p>
        {pending.length === 0 ? (
          <EmptyState iconName="star" title={t(posted.length === 0 ? 'nothingYet' : 'allDone')} />
        ) : (
          <ul className="divide-y divide-ivory-line">
            {pending.map((item) => (
              <Pending
                key={item.productId}
                item={item}
                onReview={() => {
                  setChosen(item);
                }}
              />
            ))}
          </ul>
        )}
      </SectionCard>
      {posted.length > 0 ? (
        <SectionCard title={t('postedTitle')}>
          <ul className="divide-y divide-ivory-line">
            {posted.map((review) => (
              <Posted key={review.id} review={review} />
            ))}
          </ul>
        </SectionCard>
      ) : null}
      <ReviewDialogIsland
        product={chosen}
        onClose={() => {
          setChosen(undefined);
        }}
        onPosted={() => void reload()}
      />
    </div>
  );
};
