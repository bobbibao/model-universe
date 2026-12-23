'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type JSX,
  type TouchEvent,
} from 'react';
import { Badge } from '../../atoms/badge';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Image } from '../../atoms/image';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';

const MIN_SWIPE_DISTANCE_PX = 40;
const HORIZONTAL_SWIPE_RATIO = 1.5;

interface ITouchOrigin {
  readonly x: number;
  readonly y: number;
}

export interface IProductGalleryImage {
  readonly id?: string | undefined;
  readonly src: string;
  readonly alt?: string | undefined;
}

export interface IProductGalleryLabels {
  readonly toolbarLabel?: string | undefined;
  readonly enlargePhoto: string;
  readonly closeLightbox: string;
  readonly lightboxDescription: string;
  readonly previousPhoto: string;
  readonly nextPhoto: string;
  readonly soldOut: string;
  readonly photoPosition: (current: number, count: number) => string;
  readonly thumbnailLabel: (index: number, count: number) => string;
}

const getDefaultLabels = (locale: UiLocale): IProductGalleryLabels =>
  locale === 'en'
    ? {
        enlargePhoto: 'Enlarge photo',
        closeLightbox: 'Close photo viewer',
        lightboxDescription: 'Use left and right arrow keys to switch photos, or Escape to close.',
        previousPhoto: 'Previous photo',
        nextPhoto: 'Next photo',
        soldOut: 'Sold out',
        photoPosition: (current, count) => `${current} / ${count}`,
        thumbnailLabel: (index) => `Photo ${index}`,
      }
    : {
        enlargePhoto: 'Phóng to ảnh',
        closeLightbox: 'Đóng trình xem ảnh',
        lightboxDescription: 'Dùng phím mũi tên trái hoặc phải để chuyển ảnh, hoặc nhấn Escape để đóng.',
        previousPhoto: 'Ảnh trước',
        nextPhoto: 'Ảnh tiếp theo',
        soldOut: 'Hết hàng',
        photoPosition: (current, count) => `${current} / ${count}`,
        thumbnailLabel: (index) => `Ảnh ${index}`,
      };

export interface IProductGalleryProps extends Omit<ComponentPropsWithRef<'div'>, 'children'> {
  readonly images: readonly IProductGalleryImage[];
  readonly productName: string;
  readonly toolbarLabel?: string | undefined;
  readonly isSoldOut?: boolean | undefined;
  readonly locale?: UiLocale | undefined;
  readonly initialIndex?: number | undefined;
  readonly activeIndex?: number | undefined;
  readonly onActiveIndexChange?: ((index: number) => void) | undefined;
  readonly labels?: Partial<IProductGalleryLabels> | undefined;
}

const deduplicatePhotos = (images: readonly IProductGalleryImage[]): readonly IProductGalleryImage[] => {
  const seen = new Set<string>();
  const unique: IProductGalleryImage[] = [];

  for (const image of images) {
    const trimmedSrc = image.src.trim();
    if (trimmedSrc.length === 0 || seen.has(trimmedSrc)) {
      continue;
    }
    seen.add(trimmedSrc);
    unique.push({
      id: image.id,
      src: trimmedSrc,
      alt: image.alt,
    });
  }

  return unique;
};

const clampIndex = (value: number, length: number): number => {
  if (length <= 0 || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(length - 1, Math.max(0, Math.trunc(value)));
};

export const ProductGallery = ({
  images,
  productName,
  toolbarLabel,
  isSoldOut = false,
  locale = 'vi',
  initialIndex = 0,
  activeIndex,
  onActiveIndexChange,
  labels,
  className,
  ...rest
}: IProductGalleryProps): JSX.Element => {
  const photos = useMemo(() => deduplicatePhotos(images), [images]);
  const hasPhotos = photos.length > 0;
  const photoCount = photos.length;
  const hasMultiplePhotos = photoCount > 1;
  const imageKey = useMemo(() => photos.map((photo) => photo.src).join('|'), [photos]);

  const isControlled = activeIndex !== undefined;
  const [uncontrolledIndex, setUncontrolledIndex] = useState<number>(() => clampIndex(initialIndex, photoCount));
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    if (!isControlled) {
      setUncontrolledIndex(clampIndex(initialIndex, photoCount));
    }
  }, [imageKey, initialIndex, isControlled, photoCount]);

  const safeIndex = clampIndex(isControlled ? activeIndex : uncontrolledIndex, photoCount);

  const selectIndex = useCallback(
    (nextIndex: number): void => {
      if (photoCount <= 0) {
        return;
      }
      const wrapped = ((Math.trunc(nextIndex) % photoCount) + photoCount) % photoCount;
      if (!isControlled) {
        setUncontrolledIndex(wrapped);
      }
      onActiveIndexChange?.(wrapped);
    },
    [isControlled, onActiveIndexChange, photoCount],
  );

  const moveBy = useCallback(
    (step: number): void => {
      selectIndex(safeIndex + step);
    },
    [safeIndex, selectIndex],
  );

  useEffect(() => {
    if (!isLightboxOpen || !hasMultiplePhotos) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
        return;
      }
      event.preventDefault();
      moveBy(event.key === 'ArrowLeft' ? -1 : 1);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [hasMultiplePhotos, isLightboxOpen, moveBy]);

  // Horizontal touch swipes step between photos while leaving vertical page scrolls untouched.
  const swipeOriginRef = useRef<ITouchOrigin | null>(null);
  const hasSwipedRef = useRef(false);

  const handleTouchStart = (event: TouchEvent<HTMLElement>): void => {
    if (!hasMultiplePhotos) {
      return;
    }
    const firstTouch = event.touches[0];
    if (firstTouch === undefined) {
      return;
    }
    swipeOriginRef.current = { x: firstTouch.clientX, y: firstTouch.clientY };
    hasSwipedRef.current = false;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLElement>): void => {
    const origin = swipeOriginRef.current;
    swipeOriginRef.current = null;
    if (!hasMultiplePhotos || origin === null) {
      return;
    }
    const changedTouch = event.changedTouches[0];
    if (changedTouch === undefined) {
      return;
    }
    const deltaX = changedTouch.clientX - origin.x;
    const deltaY = changedTouch.clientY - origin.y;
    if (Math.abs(deltaX) < MIN_SWIPE_DISTANCE_PX || Math.abs(deltaX) < Math.abs(deltaY) * HORIZONTAL_SWIPE_RATIO) {
      return;
    }
    hasSwipedRef.current = true;
    moveBy(deltaX < 0 ? 1 : -1);
  };

  const defaults = getDefaultLabels(locale);
  const resolvedToolbarLabel = toolbarLabel ?? labels?.toolbarLabel;
  const hasToolbarLabel = typeof resolvedToolbarLabel === 'string' && resolvedToolbarLabel.trim().length > 0;
  const resolvedLabels: IProductGalleryLabels = {
    toolbarLabel: resolvedToolbarLabel,
    enlargePhoto: labels?.enlargePhoto ?? defaults.enlargePhoto,
    closeLightbox: labels?.closeLightbox ?? defaults.closeLightbox,
    lightboxDescription: labels?.lightboxDescription ?? defaults.lightboxDescription,
    previousPhoto: labels?.previousPhoto ?? defaults.previousPhoto,
    nextPhoto: labels?.nextPhoto ?? defaults.nextPhoto,
    soldOut: labels?.soldOut ?? defaults.soldOut,
    photoPosition: labels?.photoPosition ?? defaults.photoPosition,
    thumbnailLabel: labels?.thumbnailLabel ?? defaults.thumbnailLabel,
  };

  const activePhoto = photos[safeIndex];
  const activePhotoAlt = activePhoto?.alt ?? (hasMultiplePhotos ? `${productName} - ${safeIndex + 1}` : productName);
  const positionText = hasPhotos ? resolvedLabels.photoPosition(safeIndex + 1, photoCount) : '';

  return (
    <div className={cn('flex flex-col gap-3.5', className)} {...rest}>
      {hasPhotos && hasToolbarLabel && (
        <div className="flex items-center justify-between gap-3 text-xs font-medium text-muted dark:text-bodydark2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-fill/80 px-3 py-1 text-ink-muted dark:bg-meta-4 dark:text-bodydark1">
            <Icon name="box" size={15} />
            {resolvedToolbarLabel}
          </span>
        </div>
      )}

      <button
        type="button"
        aria-label={hasPhotos ? resolvedLabels.enlargePhoto : productName}
        disabled={!hasPhotos}
        onClick={() => {
          if (hasSwipedRef.current) {
            hasSwipedRef.current = false;
            return;
          }
          if (hasPhotos) {
            setIsLightboxOpen(true);
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={cn(
          'group relative block w-full overflow-hidden rounded-[24px] border border-ivory-line bg-[#eaf0f5] text-left transition duration-200 ease-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default dark:border-strokedark dark:bg-store-card',
          hasPhotos && 'cursor-zoom-in hover:border-line-strong',
        )}
      >
        <Image
          src={activePhoto?.src ?? null}
          alt={activePhotoAlt}
          isStage
          fit="contain"
          aspectRatio="square"
          isFill
          isPriority
          sizes="(min-width: 1024px) 50vw, 100vw"
          containerClassName="mx-auto w-full max-h-[min(72vh,640px)]"
          className={cn(
            'p-4 transition-transform duration-300 ease-mu group-hover:scale-[1.015] motion-reduce:transform-none',
            isSoldOut && 'opacity-70 grayscale-[0.35]',
          )}
        />

        {isSoldOut && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-navy-950/20"
          >
            <Badge tone="neutral" appearance="solid" size="md" className="px-4 py-1.5 text-sm shadow-mu-md">
              {resolvedLabels.soldOut}
            </Badge>
          </div>
        )}

        {hasPhotos && (
          <span className="pointer-events-none absolute right-3 bottom-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-mu-sm backdrop-blur-xs transition-colors group-hover:border-brand/40 group-hover:text-brand-deep dark:border-strokedark dark:bg-boxdark/95 dark:text-white">
            <Icon name="search" size={14} />
            {resolvedLabels.enlargePhoto}
          </span>
        )}
      </button>

      {hasMultiplePhotos && (
        <div className="flex items-center justify-between gap-3">
          <span aria-live="polite" className="text-xs font-semibold text-muted tabular-nums dark:text-bodydark2">
            {positionText}
          </span>
          <div className="flex items-center gap-2">
            <IconButton
              variant="secondary"
              size="md"
              shape="circle"
              aria-label={resolvedLabels.previousPhoto}
              onClick={() => {
                moveBy(-1);
              }}
            >
              <Icon name="chevron-left" size={18} />
            </IconButton>
            <IconButton
              variant="secondary"
              size="md"
              shape="circle"
              aria-label={resolvedLabels.nextPhoto}
              onClick={() => {
                moveBy(1);
              }}
            >
              <Icon name="chevron-right" size={18} />
            </IconButton>
          </div>
        </div>
      )}

      {hasMultiplePhotos && (
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {photos.map((photo, index) => {
            const isActive = index === safeIndex;
            const thumbAlt = photo.alt ?? `${productName} - ${index + 1}`;
            return (
              <button
                key={photo.id ?? `${photo.src}-${index}`}
                type="button"
                aria-label={resolvedLabels.thumbnailLabel(index + 1, photoCount)}
                aria-pressed={isActive}
                onClick={() => {
                  selectIndex(index);
                }}
                className={cn(
                  'relative aspect-square min-h-11 min-w-11 overflow-hidden rounded-control border-2 bg-[#eaf0f5] transition duration-150 ease-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:bg-store-card',
                  isActive
                    ? 'border-navy-900 shadow-mu-sm dark:border-brand-glow'
                    : 'border-transparent opacity-80 hover:border-line-strong hover:opacity-100',
                )}
              >
                <Image src={photo.src} alt={thumbAlt} fit="contain" isFill sizes="120px" className="p-1" />
              </button>
            );
          })}
        </div>
      )}

      <DialogPrimitive.Root open={isLightboxOpen} onOpenChange={setIsLightboxOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/85 backdrop-blur-xs" />
          <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[92vh] w-[min(94vw,860px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-panel border border-line bg-surface p-4 shadow-mu-md outline-none sm:p-5 dark:border-strokedark dark:bg-boxdark">
            <div className="flex items-center justify-between gap-3">
              <DialogPrimitive.Title className="truncate text-sm font-semibold text-ink dark:text-white">
                {resolvedLabels.enlargePhoto}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <IconButton variant="ghost" size="md" shape="circle" aria-label={resolvedLabels.closeLightbox}>
                  <Icon name="close" size={18} />
                </IconButton>
              </DialogPrimitive.Close>
            </div>

            <DialogPrimitive.Description className="sr-only">
              {resolvedLabels.lightboxDescription}
            </DialogPrimitive.Description>

            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative flex aspect-square max-h-[68vh] w-full items-center justify-center overflow-hidden rounded-card bg-[#eaf0f5] dark:bg-store-card"
            >
              <Image
                src={activePhoto?.src ?? null}
                alt={activePhotoAlt}
                fit="contain"
                isFill
                sizes="(min-width: 768px) 780px, 94vw"
                className="p-3"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <IconButton
                variant="secondary"
                size="md"
                shape="circle"
                disabled={!hasMultiplePhotos}
                aria-label={resolvedLabels.previousPhoto}
                onClick={() => {
                  moveBy(-1);
                }}
              >
                <Icon name="chevron-left" size={18} />
              </IconButton>

              <span aria-live="polite" className="text-sm font-semibold text-ink tabular-nums dark:text-white">
                {positionText}
              </span>

              <IconButton
                variant="secondary"
                size="md"
                shape="circle"
                disabled={!hasMultiplePhotos}
                aria-label={resolvedLabels.nextPhoto}
                onClick={() => {
                  moveBy(1);
                }}
              >
                <Icon name="chevron-right" size={18} />
              </IconButton>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
};
