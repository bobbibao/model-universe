'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { QUICK_TAG_KEYS, STARS, type Stars, tagWords } from '../utils/review';

const STAR =
  'M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z';
const CHECK =
  'M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z';
const LEFT_TO_RIGHT = STARS.toReversed();

interface IStarChoiceProps {
  readonly rating: Stars;
  readonly onChange: (rating: Stars) => void;
}

export const StarChoice = ({ rating, onChange }: IStarChoiceProps) => {
  const t = useTranslations('reviewForm');
  const [pointed, setPointed] = useState<Stars>();
  const shown = pointed ?? rating;
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={t('overall')}>
      <span className="text-sm font-medium text-body dark:text-store-muted">{t('overall')}</span>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          {LEFT_TO_RIGHT.map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => {
                onChange(star);
              }}
              onMouseEnter={() => {
                setPointed(star);
              }}
              onMouseLeave={() => {
                setPointed(undefined);
              }}
              aria-label={t('star', { count: star })}
              aria-pressed={star === rating}
              className="review-form-star group relative p-1 transition-transform hover:scale-110"
            >
              <svg
                className={`h-8 w-8 transition-colors ${
                  star <= shown
                    ? 'fill-brand-hover text-brand-hover'
                    : 'fill-stroke text-stroke dark:fill-store-card dark:text-store-card'
                }`}
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={STAR} />
              </svg>
            </button>
          ))}
        </div>
        <span className="text-sm font-medium text-gray-900 dark:text-white">{t(`ratingLabels.${shown}`)}</span>
      </div>
    </div>
  );
};

interface ITagChoiceProps {
  readonly tags: readonly string[];
  readonly onChange: (tags: readonly string[]) => void;
}

export const TagChoice = ({ tags, onChange }: ITagChoiceProps) => {
  const t = useTranslations('reviewForm');
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={t('highlights')}>
      <span className="text-sm font-medium text-body dark:text-store-muted">{t('highlights')}</span>
      <div className="flex flex-wrap gap-2">
        {QUICK_TAG_KEYS.map((key) => {
          const words = tagWords(key);
          const isChosen = tags.includes(words);
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onChange(isChosen ? tags.filter((tag) => tag !== words) : [...tags, words]);
              }}
              aria-pressed={isChosen}
              className={`review-form-tag ${isChosen ? 'is-selected' : ''}`}
            >
              {isChosen ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d={CHECK} clipRule="evenodd" />
                </svg>
              ) : null}
              {t(`tags.${key}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
