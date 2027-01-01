import { REVIEW_WITH_MEDIA_POINTS, reviewPoints } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { TextAreaField, TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { celebrateReward } from '@/features/loyalty/utils/celebrate';
import { useSession } from '@/features/session/components/session-provider';
import { signInPath } from '@/features/session/utils/return-path';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { answerOf, ApiProblem, visitorApi } from '@/lib/api/visitor-api';
import { StarChoice, TagChoice } from './review-choices';
import { ReviewFiles } from './review-files';
import { QUICK_TAG_KEYS, type Stars, tagWords } from '../utils/review';
import { type IReviewDraft, readReviewDraft, removeReviewDraft, writeReviewDraft } from '../utils/review-draft';
import { useReviewFiles } from '../hooks/use-review-files';

const TITLE_MAX = 120;
const CONTENT_MAX = 2000;
const LIKELY_TAGS = QUICK_TAG_KEYS.slice(0, 2).map(tagWords);

const isSameTags = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((tag, index) => tag === right[index]);

const isBlankDraft = (draft: IReviewDraft): boolean =>
  draft.title.trim() === '' &&
  draft.content.trim() === '' &&
  draft.files.length === 0 &&
  draft.rating === 5 &&
  isSameTags(draft.tags, LIKELY_TAGS);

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

export interface IReviewFormProps {
  readonly productId: number;
  /** In a sheet the form has no frame of its own. */
  readonly variant?: 'page' | 'sheet';
  readonly onPosted: () => void;
}

export const ReviewForm = ({ productId, variant = 'page', onPosted }: IReviewFormProps) => {
  const t = useTranslations('reviewForm');
  const tSaved = useTranslations('saved');
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const { account } = useSession();
  const problemText = useAccountProblem();
  const [ownerId, setOwnerId] = useState<number | undefined>(account?.id);
  const [restored] = useState(() => (account?.id === undefined ? undefined : readReviewDraft(account.id, productId)));
  const media = useReviewFiles(restored?.files);
  const [rating, setRating] = useState<Stars>(() => restored?.rating ?? 5);
  const [tags, setTags] = useState<readonly string[]>(() => restored?.tags ?? LIKELY_TAGS);
  const [title, setTitle] = useState(() => restored?.title ?? '');
  const [content, setContent] = useState(() => restored?.content ?? '');
  const [isTitleMissing, setIsTitleMissing] = useState(false);
  const [signedOutProblem, setSignedOutProblem] = useState<string>();
  const [isSending, setIsSending] = useState(false);
  const fileIds = media.files.map(({ id }) => id);
  const hasMedia = fileIds.length > 0;
  const returnHref = signInPath(`${pathname}${globalThis.location.search}${variant === 'page' ? '#reviews' : ''}`);

  useEffect(() => {
    if (account?.id !== undefined) setOwnerId(account.id);
  }, [account?.id]);

  useEffect(() => {
    if (ownerId === undefined) return;
    const draft: IReviewDraft = { rating, tags, title, content, files: media.files };
    if (isBlankDraft(draft)) {
      removeReviewDraft(ownerId, productId);
      return;
    }
    writeReviewDraft(ownerId, productId, draft);
  }, [ownerId, productId, rating, tags, title, content, media.files]);

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (isSending || media.isUploading) return;
    const isMissing = title.trim() === '';
    setIsTitleMissing(isMissing);
    if (isMissing) return;
    setSignedOutProblem(undefined);
    setIsSending(true);
    try {
      const words = { title: title.trim(), content: content.trim() };
      const { points, balance } = await answerOf(
        visitorApi().POST('/api/v1/reviews', { body: { productId, rating, ...words, fileIds, tags: [...tags] } }),
      );
      if (ownerId !== undefined) removeReviewDraft(ownerId, productId);
      if (points > 0) celebrateReward({ points, balance, title: t('thanks') });
      else notify({ tone: 'success', title: t('posted') });
      onPosted();
    } catch (error) {
      const isSignedOut = error instanceof ApiProblem && error.isSignedOut;
      if (isSignedOut && ownerId !== undefined) {
        writeReviewDraft(ownerId, productId, { rating, tags, title, content, files: media.files });
      }
      const message = problemText(error);
      if (isSignedOut) setSignedOutProblem(message);
      notify({
        tone: 'danger',
        title: message,
        ...(isSignedOut
          ? {
              action: {
                label: tSaved('signIn'),
                onClick: () => {
                  router.push(returnHref);
                },
              },
            }
          : {}),
      });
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
          if (isTitleMissing && event.target.value.trim() !== '') setIsTitleMissing(false);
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
      {signedOutProblem === undefined ? null : (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-danger">
          <span>{signedOutProblem}</span>
          <Link href={returnHref} className="font-semibold underline">
            {tSaved('signIn')}
          </Link>
        </div>
      )}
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
