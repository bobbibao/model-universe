'use client';

import { Button, cn, FormField, Icon, Image, Input, Modal, Rating, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS, reviewPoints } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { QUICK_TAG_KEYS, STARS, type Stars, tagWords } from '../review';

const TITLE_MAX = 120;
const CONTENT_MAX = 2000;
const MAX_FILES = 6;

export interface IReviewedProduct {
  readonly productId: number;
  readonly productName: string;
  readonly imageUrl: string;
}

/** What the customer said already. */
interface IReviewDraft {
  readonly rating?: number | undefined;
  readonly title?: string | undefined;
  readonly content?: string | undefined;
}

const starsOf = (rating: number | undefined): Stars => STARS.find((stars) => stars === rating) ?? 5;

interface IReviewFormProps {
  readonly product: IReviewedProduct;
  readonly draft?: IReviewDraft | undefined;
  readonly onPosted: () => void;
}

const ReviewForm = ({ product, draft, onPosted }: IReviewFormProps) => {
  const t = useTranslations('reviews');
  const { notify } = useToast();
  const { locale } = useShopFormat();
  const problemText = useAccountProblem();
  const files = useEvidence('review');
  const [rating, setRating] = useState(() => starsOf(draft?.rating));
  const [tags, setTags] = useState<readonly string[]>([]);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [content, setContent] = useState(draft?.content ?? '');
  const [isTitleMissing, setIsTitleMissing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const hasMedia = files.ids.length > 0;

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const isMissing = title.trim() === '';
    setIsTitleMissing(isMissing);
    if (isMissing) return;
    setProblem(undefined);
    setIsSending(true);
    try {
      const { points, balance } = await answerOf(
        visitorApi().POST('/api/v1/reviews', {
          body: {
            ...{ productId: product.productId, rating, title: title.trim(), content: content.trim() },
            ...{ fileIds: files.ids, tags: [...tags] },
          },
        }),
      );
      notify({
        tone: 'success',
        title: t('thanks'),
        description: points > 0 ? t('earned', { points, balance: balance.toLocaleString(locale) }) : t('posted'),
      });
      onPosted();
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form className="space-y-6" noValidate onSubmit={(event) => void send(event)}>
      <div className="flex items-center gap-3">
        <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
          <Image src={product.imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
        </span>
        <p className="min-w-0 font-semibold wrap-anywhere text-navy-950">{product.productName}</p>
      </div>

      <div>
        <p className="text-sm font-medium text-ink">{t('overall')}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3">
          <Rating
            value={rating}
            size="lg"
            label={t('overall')}
            starLabel={(count) => t('stars', { count })}
            onValueChange={(value) => {
              setRating(starsOf(value));
            }}
          />
          <span className="text-sm font-semibold text-ink">{t(`ratings.${rating}`)}</span>
        </div>
      </div>

      <div role="group" aria-label={t('highlights')}>
        <p className="text-sm font-medium text-ink">{t('highlights')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_TAG_KEYS.map((key) => {
            const words = tagWords(key);
            const isChosen = tags.includes(words);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isChosen}
                onClick={() => {
                  setTags(isChosen ? tags.filter((tag) => tag !== words) : [...tags, words]);
                }}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm transition-colors hover:border-brand',
                  isChosen
                    ? 'border-navy-950 bg-navy-950 font-semibold text-white'
                    : 'border-ivory-line bg-surface text-ink',
                )}
              >
                {isChosen ? <Icon name="check" size={14} /> : null}
                {t(`tags.${key}`)}
              </button>
            );
          })}
        </div>
      </div>

      <FormField label={t('titleLabel')} isRequired error={isTitleMissing ? t('titleMissing') : undefined}>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            inputSize="lg"
            maxLength={TITLE_MAX}
            placeholder={t('titlePlaceholder')}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setIsTitleMissing(false);
            }}
          />
        )}
      </FormField>
      <FormField label={t('contentLabel')}>
        {({ hasError, ...attrs }) => (
          <Textarea
            {...attrs}
            hasError={hasError}
            rows={4}
            maxLength={CONTENT_MAX}
            placeholder={t('contentPlaceholder')}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
            }}
          />
        )}
      </FormField>
      <EvidenceField evidence={files} label={t('filesLabel')} hint={t('filesHint')} maxFiles={MAX_FILES} />

      <p className="text-sm leading-6 text-muted">
        {t('pointsNote', { plain: REVIEW_POINTS, media: REVIEW_WITH_MEDIA_POINTS })}
      </p>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <Button type="submit" className="w-full" isLoading={isSending} disabled={files.isUploading}>
        {t('send', { points: reviewPoints(hasMedia) })}
      </Button>
    </form>
  );
};

export interface IReviewDialogIslandProps {
  /** The dialog is open as long as there is a product to review. */
  readonly product: IReviewedProduct | undefined;
  readonly draft?: IReviewDraft | undefined;
  readonly onClose: () => void;
  readonly onPosted: () => void;
}

/** Stays open when somebody clicks beside it, so that no written word gets lost. */
export const ReviewDialogIsland = ({ product, draft, onClose, onPosted }: IReviewDialogIslandProps) => {
  const t = useTranslations('reviews');
  return (
    <Modal
      isOpen={product !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      variant="sheet"
      size="lg"
      title={t('formTitle')}
      description={t('rule')}
      closeLabel={t('close')}
      shouldCloseOnOverlayClick={false}
    >
      {product ? (
        <ReviewForm
          product={product}
          draft={draft}
          onPosted={() => {
            onClose();
            onPosted();
          }}
        />
      ) : null}
    </Modal>
  );
};
