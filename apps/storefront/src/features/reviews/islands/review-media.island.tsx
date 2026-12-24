'use client';

import { Icon, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ReviewMedia } from '../review';

export interface IReviewMediaIslandProps {
  readonly media: readonly ReviewMedia[];
  /** What the photos show, for somebody who cannot see them. */
  readonly productName: string;
}

/** The photos and videos of buyers, small; one opens large. */
export const ReviewMediaIsland = ({ media, productName }: IReviewMediaIslandProps) => {
  const t = useTranslations('reviews');
  const [shown, setShown] = useState<ReviewMedia>();
  if (media.length === 0) return null;

  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {media.map((item, index) => (
          <li key={item.url}>
            <button
              type="button"
              aria-label={t(item.type === 'video' ? 'openVideo' : 'openPhoto', { number: index + 1 })}
              onClick={() => {
                setShown(item);
              }}
              className="relative block h-20 w-20 cursor-pointer overflow-hidden rounded-control border border-ivory-line bg-paper transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {item.type === 'video' ? (
                <>
                  <video src={item.url} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                  <span className="absolute inset-0 grid place-items-center bg-navy-950/30 text-white">
                    <Icon name="play" size={22} />
                  </span>
                </>
              ) : (
                // The buyer's own file: the storage already keeps it small, and it may be there only in a moment.
                <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <Modal
        isOpen={shown !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) setShown(undefined);
        }}
        title={productName}
        closeLabel={t('close')}
        size="lg"
      >
        {shown?.type === 'video' ? (
          <video src={shown.url} controls autoPlay playsInline className="mx-auto max-h-[70dvh] max-w-full" />
        ) : null}
        {shown?.type === 'image' ? (
          <img
            src={shown.url}
            alt={t('photoOf', { name: productName })}
            className="mx-auto max-h-[70dvh] max-w-full object-contain"
          />
        ) : null}
      </Modal>
    </>
  );
};
