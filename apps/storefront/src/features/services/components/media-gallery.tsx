import { useTranslations } from 'next-intl';
import { type TouchEvent, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LineIcon } from '@/components/icons/line-icon';
import { evidencePath, isVideo } from '@/features/requests/utils/evidence';
import { lockPageScroll } from '@/lib/dom/scroll-lock';

interface IGalleryFile {
  readonly id: number;
  readonly originalName: string;
  readonly mimeType: string;
}

/** A shorter move, or one that goes up or down more than sideways, turns no page. */
const SWIPE_PX = 40;
const SWIPE_SLOPE = 1.5;
const FOCUSABLE = 'button:not([disabled]), a[href], video[controls], [tabindex="0"]';

const keepFocusIn = (event: KeyboardEvent, dialog: HTMLElement | null): void => {
  const controls = [...(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dialog?.focus();
  } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

interface ILightboxProps {
  readonly files: readonly IGalleryFile[];
  readonly index: number;
  readonly badge?: string | undefined;
  readonly onIndex: (index: number) => void;
  readonly onClose: () => void;
}

/** One file as large as the window, with the others below it. Arrow keys and a swipe turn the pages. */
const Lightbox = ({ files, index, badge, onIndex, onClose }: ILightboxProps) => {
  const t = useTranslations('mediaGallery');
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const file = files[index];
  const count = files.length;
  const turn = useCallback(
    (by: number): void => {
      onIndex((index + by + count) % count);
    },
    [count, index, onIndex],
  );

  useEffect(() => {
    const before = document.activeElement;
    const unlock = lockPageScroll();
    (closeButton.current ?? dialog.current)?.focus();
    return () => {
      unlock();
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') turn(1);
      if (event.key === 'ArrowLeft') turn(-1);
      if (event.key === 'Tab') keepFocusIn(event, dialog.current);
    };
    globalThis.addEventListener('keydown', onKeyDown);
    return () => {
      globalThis.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, turn]);

  // A video keeps the swipe for its own controls.
  const onTouchStart = ({ touches, target }: TouchEvent): void => {
    const touch = touches[0];
    const isOnVideo = target instanceof Element && target.closest('video') !== null;
    swipeStart.current = touch && !isOnVideo ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = ({ changedTouches }: TouchEvent): void => {
    const start = swipeStart.current;
    const touch = changedTouches[0];
    swipeStart.current = null;
    if (!start || !touch || count < 2) return;
    const across = touch.clientX - start.x;
    const down = touch.clientY - start.y;
    if (Math.abs(across) >= SWIPE_PX && Math.abs(across) >= Math.abs(down) * SWIPE_SLOPE) turn(across < 0 ? 1 : -1);
  };

  if (!file) return null;
  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className="fixed inset-0 flex flex-col justify-between p-4 text-white animate-fadeIn"
      style={{
        backgroundColor: 'rgba(15, 23, 42, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        zIndex: 999999,
      }}
      role="dialog"
      aria-modal="true"
      aria-label={file.originalName}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/15 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white shadow-xs">
            {index + 1} / {count}
          </span>
          <span className="min-w-0 truncate max-w-[200px] sm:max-w-md text-sm font-bold text-white">
            {file.originalName}
          </span>
          {badge ? (
            <span className="hidden sm:inline-block rounded-md bg-slate-800 px-2.5 py-0.5 text-[11px] font-bold text-white">
              {badge}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={evidencePath(file.id)}
            target="_blank"
            rel="noreferrer"
            aria-label={t('openTab')}
            title={t('openTab')}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25 shadow-xs max-[640px]:flex max-[640px]:h-11 max-[640px]:w-11 max-[640px]:items-center max-[640px]:justify-center max-[640px]:p-0 max-[640px]:text-base"
          >
            <span className="max-[640px]:hidden">{t('openTab')} </span>↗
          </a>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="flex h-8 w-8 max-[640px]:h-11 max-[640px]:w-11 items-center justify-center rounded-lg bg-white/20 text-white font-bold transition-colors hover:bg-white/35 shadow-xs"
          >
            ✕
          </button>
        </div>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden py-4"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {count > 1 ? (
          <button
            type="button"
            onClick={() => {
              turn(-1);
            }}
            aria-label={t('previous')}
            className="absolute left-2 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-2xl font-bold text-white shadow-xl border border-white/20 backdrop-blur-xs transition-all hover:scale-110 hover:bg-black sm:left-6"
          >
            ‹
          </button>
        ) : null}
        <div className="flex max-h-[75vh] max-w-[88vw] items-center justify-center rounded-2xl bg-slate-900/80 p-2 border border-white/10 shadow-2xl overflow-hidden">
          {isVideo(file.mimeType) ? (
            <video
              src={evidencePath(file.id)}
              controls
              autoPlay
              playsInline
              className="max-h-[72vh] max-w-[85vw] rounded-xl shadow-2xl"
            />
          ) : (
            <img
              src={evidencePath(file.id)}
              alt={file.originalName}
              className="max-h-[72vh] max-w-[85vw] min-w-[260px] min-h-[200px] rounded-xl object-contain shadow-2xl transition-all select-none"
            />
          )}
        </div>
        {count > 1 ? (
          <button
            type="button"
            onClick={() => {
              turn(1);
            }}
            aria-label={t('next')}
            className="absolute right-2 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-2xl font-bold text-white shadow-xl border border-white/20 backdrop-blur-xs transition-all hover:scale-110 hover:bg-black sm:right-6"
          >
            ›
          </button>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="flex shrink-0 items-center justify-center overflow-x-auto border-t border-white/15 pt-3">
          <div className="flex gap-2 pb-1">
            {files.map(({ id, mimeType, originalName }, at) => (
              <button
                key={id}
                type="button"
                aria-label={originalName}
                onClick={() => {
                  onIndex(at);
                }}
                className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                  at === index
                    ? 'scale-110 border-white ring-2 ring-slate-600 shadow-lg'
                    : 'border-white/20 opacity-60 hover:opacity-100 hover:scale-105'
                }`}
              >
                {isVideo(mimeType) ? (
                  <div className="flex h-full w-full items-center justify-center bg-slate-800 text-xs font-bold text-white">
                    ▶
                  </div>
                ) : (
                  <img src={evidencePath(id)} alt="" className="h-full w-full object-cover" />
                )}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

/** A small picture of a file; a video and a file that cannot be read show their name. */
const Thumbnail = ({ file }: { readonly file: IGalleryFile }) => {
  const t = useTranslations('mediaGallery');
  const [isBroken, setIsBroken] = useState(false);
  if (isVideo(file.mimeType))
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-900 p-2 text-center text-white">
        <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white transition-transform group-hover:scale-110">
          <span className="text-base font-bold">▶</span>
        </div>
        <span className="line-clamp-2 px-1 text-[11px] font-medium text-slate-200">{file.originalName}</span>
        <span className="mt-1 rounded bg-black/60 px-1.5 py-0.5 text-[12px] text-slate-200">Video</span>
      </div>
    );
  if (isBroken)
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-2 text-center text-slate-400 dark:bg-meta-4/40">
        <LineIcon name="close" size={20} />
        <span className="mt-1 line-clamp-1 text-[10px]">{file.originalName}</span>
      </div>
    );
  return (
    <>
      <img
        src={evidencePath(file.id)}
        alt={file.originalName}
        loading="lazy"
        onError={() => {
          setIsBroken(true);
        }}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-md backdrop-blur-xs">
          <LineIcon name="search" size={13} />
          {t('zoom')}
        </span>
      </div>
    </>
  );
};

export interface IMediaGalleryProps {
  readonly files: readonly IGalleryFile[];
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly badge?: string | undefined;
  readonly emptyMessage?: string | undefined;
}

/** The photos and videos of a request. */
export const MediaGallery = ({ files, title, subtitle, badge, emptyMessage }: IMediaGalleryProps) => {
  const t = useTranslations('mediaGallery');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const close = useCallback((): void => {
    setOpenIndex(null);
  }, []);

  return (
    <div className="service-media-gallery rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-strokedark dark:bg-boxdark">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-strokedark">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-meta-4 dark:text-slate-200">
            <LineIcon name="box" size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
              {badge ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-meta-4 dark:text-slate-300">
                  {badge}
                </span>
              ) : null}
            </div>
            {subtitle ? <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
          </div>
        </div>
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span
            className={
              files.length > 0
                ? 'inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 dark:bg-meta-4'
                : 'text-slate-400'
            }
          >
            {t('files', { count: files.length })}
          </span>
        </div>
      </div>

      <div className="pt-3">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-7 text-center dark:border-strokedark">
            <div className="mb-2 text-slate-400">
              <LineIcon name="box" size={24} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{emptyMessage ?? t('empty')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {files.map((file, index) => (
              <div
                key={file.id}
                onClick={() => {
                  setOpenIndex(index);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  setOpenIndex(index);
                }}
                className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50 transition-all duration-200 hover:border-slate-600/70 hover:shadow-md focus:ring-2 focus:ring-slate-800 focus:outline-none dark:border-strokedark dark:bg-meta-4/20"
              >
                <Thumbnail file={file} />
                <div className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
                  #{index + 1}
                </div>
                <div className="absolute right-0 bottom-0 left-0 truncate bg-black/55 px-1.5 py-0.5 text-[10px] text-white/90 backdrop-blur-xs">
                  {file.originalName}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {openIndex === null
        ? null
        : createPortal(
            <Lightbox files={files} index={openIndex} badge={badge} onIndex={setOpenIndex} onClose={close} />,
            document.body,
          )}
    </div>
  );
};
