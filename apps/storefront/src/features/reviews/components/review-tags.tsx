'use client';

import { Badge } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { quickTagOf } from '../review';

/** The quick tags of a review in the language of the page; other words stay as they were written. */
export const ReviewTags = ({ tags }: { readonly tags: readonly string[] }) => {
  const t = useTranslations('reviews');
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {[...new Set(tags)].map((words) => {
        const key = quickTagOf(words);
        return (
          <li key={words}>
            <Badge tone="neutral" appearance="soft" size="sm">
              {key ? t(`tags.${key}`) : words}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
};
