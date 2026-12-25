'use client';

import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { evidencePath, evidenceTypes, type IEvidence, isVideo } from '@/features/requests/utils/evidence';
import { MAX_FILES, type useReviewFiles } from '../hooks/use-review-files';

const CAMERA =
  'M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z';
const LENS = 'M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z';
const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round', strokeWidth: '1.5' } as const;

interface IPreviewProps {
  readonly file: IEvidence;
  readonly onRemove: () => void;
}

const Preview = ({ file: { id, name, mimeType }, onRemove }: IPreviewProps) => {
  const t = useTranslations('reviewForm');
  const src = evidencePath(id);
  return (
    <div className="group relative aspect-square overflow-hidden rounded-lg border border-stroke bg-gray-100 dark:border-store-card dark:bg-store-card">
      {isVideo(mimeType) ? (
        <div className="relative h-full w-full">
          <video src={src} className="h-full w-full object-cover" preload="metadata" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-black shadow">
              <svg className="h-4 w-4 fill-current ml-0.5" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
          </div>
          <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[10px] font-semibold text-white">
            VIDEO
          </span>
        </div>
      ) : (
        <img src={src} alt={name || t('mediaAlt')} className="h-full w-full object-cover" />
      )}
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-1 top-1 flex h-6 w-6 items-center after:absolute after:-inset-2.5 after:content-[''] max-[640px]:h-8 max-[640px]:w-8 max-[640px]:after:-inset-1.5 justify-center rounded-full bg-black/70 text-white shadow-md transition-all hover:bg-red-600 focus:outline-none"
        aria-label={t('removeFile')}
      >
        ×
      </button>
    </div>
  );
};

const DropFace = ({ isUploading }: { readonly isUploading: boolean }) => {
  const t = useTranslations('reviewForm');
  if (isUploading)
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        <span className="text-[11px] text-body dark:text-store-muted">{t('uploading')}</span>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-1 text-gray-500 dark:text-gray-400">
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path {...ROUND} d={CAMERA} />
        <path {...ROUND} d={LENS} />
      </svg>
      <span className="text-[11px] font-medium leading-tight">{t('addMedia')}</span>
    </div>
  );
};

/** The photos and videos of a review: dropped or chosen, shown small, taken out again. */
export const ReviewFiles = ({ files, isUploading, add, remove }: ReturnType<typeof useReviewFiles>) => {
  const t = useTranslations('reviewForm');
  const input = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label htmlFor="review-files" className="text-sm font-medium text-body dark:text-store-muted">
          {t('media', { count: files.length, max: MAX_FILES })}
        </label>
        <span className="text-xs font-medium text-[var(--mu-gold-deep)]">
          {t('mediaBonus', { points: REVIEW_WITH_MEDIA_POINTS - REVIEW_POINTS })}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {files.map((file) => (
          <Preview
            key={file.id}
            file={file}
            onRemove={() => {
              remove(file.id);
            }}
          />
        ))}
        {files.length < MAX_FILES ? (
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              input.current?.click();
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => {
              setIsDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              void add([...event.dataTransfer.files]);
            }}
            onClick={() => input.current?.click()}
            className={`flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-2 text-center transition-all ${
              isDragging
                ? 'border-brand bg-brand/10'
                : 'border-stroke bg-gray-50/60 hover:border-brand hover:bg-gray-100 dark:border-store-card dark:bg-store-card/40 dark:hover:bg-store-card/80'
            }`}
          >
            <DropFace isUploading={isUploading} />
          </div>
        ) : null}
      </div>
      <input
        ref={input}
        id="review-files"
        type="file"
        multiple
        accept={evidenceTypes('review').join(',')}
        className="hidden"
        onChange={({ currentTarget }) => {
          const chosen = [...(currentTarget.files ?? [])];
          currentTarget.value = '';
          void add(chosen);
        }}
      />
      <p className="text-[11px] text-body dark:text-store-muted">{t('formats')}</p>
    </div>
  );
};
