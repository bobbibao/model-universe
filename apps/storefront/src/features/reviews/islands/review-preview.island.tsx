'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import type { ReviewMedia } from '../review';

export interface IReviewPreviewIslandProps {
  readonly media: ReviewMedia;
  readonly onClose: () => void;
}

/** A photo or video of a buyer, large. Escape and the backdrop close it, and the focus goes back. */
export const ReviewPreviewIsland = ({ media, onClose }: IReviewPreviewIslandProps) => {
  const t = useTranslations('reviewRewards');
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);

  useEffect(() => {
    const opener = document.activeElement;
    button.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current();
    };
    globalThis.addEventListener('keydown', onKeyDown);
    return () => {
      globalThis.removeEventListener('keydown', onKeyDown);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-99999 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('previewTitle')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-xl bg-black shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 max-[640px]:h-11 max-[640px]:w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur hover:bg-black/90 focus:outline-none"
          aria-label={t('close')}
          ref={button}
        >
          ✕
        </button>
        {media.type === 'video' ? (
          <video src={media.url} controls autoPlay className="max-h-[85vh] max-w-[85vw] rounded-xl" />
        ) : (
          <img src={media.url} alt={t('buyerPhoto')} className="max-h-[85vh] max-w-[85vw] rounded-xl object-contain" />
        )}
      </div>
    </div>
  );
};
