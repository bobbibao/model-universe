'use client';

import { REVIEW_WITH_MEDIA_POINTS, reviewPoints } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { TextAreaField, TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { celebrateReward } from '@/features/loyalty/celebrate';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { StarChoice, TagChoice } from '../components/review-choices';
import { ReviewFiles } from '../components/review-files';
import { QUICK_TAG_KEYS, STARS, type Stars, tagWords } from '../review';
import { useReviewFiles } from '../use-review-files';

const TITLE_MAX = 120;
const CONTENT_MAX = 2000;
const LIKELY_TAGS = QUICK_TAG_KEYS.slice(0, 2).map(tagWords);

/** What the customer said already. */
export interface IReviewDraft {
  readonly rating?: number | undefined;
  readonly title?: string | undefined;
  readonly content?: string | undefined;
}

const starsOf = (rating: number | undefined): Stars => STARS.find((stars) => stars === rating) ?? 5;

const SubmitFace = ({ isSending }: { readonly isSending: boolean }) => {
  const t = useTranslations('reviewForm');
  return isSending ? (
    <>
      <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      <span>{t('sending')}</span>
    </>
  ) : (
    <>
      <span>{t('send')}</span>
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
      </svg>
    </>
  );
};

export interface IReviewFormIslandProps {
  readonly productId: number;
  readonly draft?: IReviewDraft | undefined;
  /** In a sheet the form has no frame of its own. */
  readonly variant?: 'page' | 'sheet';
  readonly onPosted: () => void;
}

export const ReviewFormIsland = ({ productId, draft, variant = 'page', onPosted }: IReviewFormIslandProps) => {
  const t = useTranslations('reviewForm');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const media = useReviewFiles();
  const [rating, setRating] = useState(() => starsOf(draft?.rating));
  const [tags, setTags] = useState<readonly string[]>(LIKELY_TAGS);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [content, setContent] = useState(draft?.content ?? '');
  const [isTitleMissing, setIsTitleMissing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const fileIds = media.files.map(({ id }) => id);
  const hasMedia = fileIds.length > 0;

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const isMissing = title.trim() === '';
    setIsTitleMissing(isMissing);
    if (isMissing) return;
    setIsSending(true);
    try {
      const words = { title: title.trim(), content: content.trim() };
      const { points, balance } = await answerOf(
        visitorApi().POST('/api/v1/reviews', { body: { productId, rating, ...words, fileIds, tags: [...tags] } }),
      );
      if (points > 0) celebrateReward({ points, balance, title: t('thanks') });
      else notify({ tone: 'success', title: t('posted') });
      onPosted();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      id="review-form"
      onSubmit={(event) => void send(event)}
      className={`review-form is-${variant} flex scroll-mt-24 flex-col gap-5`}
      noValidate
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('heading')}</h3>
          <span className="points-chip is-large" aria-live="polite">
            {t('points', { points: reviewPoints(hasMedia) })}
            {hasMedia ? null : <small> · {t('withMedia', { points: REVIEW_WITH_MEDIA_POINTS })}</small>}
          </span>
        </div>
        <p className="text-sm text-body dark:text-store-muted">{t('pointsNote')}</p>
      </div>
      <StarChoice rating={rating} onChange={setRating} />
      <TagChoice tags={tags} onChange={setTags} />
      <ReviewFiles {...media} />
      <TextField
        label={t('title')}
        name="reviewTitle"
        placeholder={t('titlePlaceholder')}
        maxLength={TITLE_MAX}
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
        error={isTitleMissing ? t('titleRequired') : undefined}
      />
      <TextAreaField
        id="reviewContent"
        label={t('content')}
        rows={4}
        maxLength={CONTENT_MAX}
        placeholder={t('contentPlaceholder')}
        value={content}
        onChange={(event) => {
          setContent(event.target.value);
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-2 border-t border-stroke dark:border-store-card">
        <div className="text-xs text-body dark:text-store-muted">{t('rule')}</div>
        <button
          type="submit"
          disabled={isSending || media.isUploading}
          className="mu-button inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <SubmitFace isSending={isSending} />
        </button>
      </div>
    </form>
  );
};
