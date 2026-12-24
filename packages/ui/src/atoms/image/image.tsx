'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type SyntheticEvent } from 'react';
import { cn } from '../../lib/cn';
import { useImageSource } from './image-source';

const FALLBACK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">' +
  '<rect width="400" height="400" fill="#ede7da"/>' +
  '<g fill="none" stroke="#8a99af" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="116" y="124" width="168" height="152" rx="16"/>' +
  '<circle cx="164" cy="174" r="16"/>' +
  '<path d="m124 252 52-48 40 36 28-24 32 36"/>' +
  '</g>' +
  '</svg>';

export const DEFAULT_IMAGE_FALLBACK_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(FALLBACK_SVG)}`;

export const getOptimizedImageUrl = (
  url?: string | null,
  fallbackUrl: string = DEFAULT_IMAGE_FALLBACK_DATA_URI,
): string => {
  const trimmed = url?.trim() ?? '';
  if (trimmed.length === 0) {
    return fallbackUrl;
  }
  if (trimmed.includes('susercontent.com/file/') && !trimmed.includes('_tn')) {
    return `${trimmed}_tn.webp`;
  }
  return trimmed;
};

export const imageVariants = cva('block max-w-full transition-opacity', {
  variants: {
    fit: {
      cover: 'object-cover',
      contain: 'object-contain',
    },
    aspectRatio: {
      auto: '',
      square: 'aspect-square',
      fourThree: 'aspect-[4/3]',
      wide: 'aspect-video',
    },
    isFill: {
      true: 'absolute inset-0 h-full w-full',
      false: '',
    },
    isStage: {
      true: 'bg-[#eaf0f5] dark:bg-store-card',
      false: '',
    },
  },
  defaultVariants: {
    fit: 'cover',
    aspectRatio: 'auto',
    isFill: false,
    isStage: false,
  },
});

export interface IImageProps
  extends
    Omit<ComponentPropsWithoutRef<'img'>, 'src' | 'alt' | 'width' | 'height' | 'loading' | 'fetchPriority'>,
    VariantProps<typeof imageVariants> {
  readonly src?: string | null | undefined;
  readonly alt: string;
  readonly fallbackSrc?: string | undefined;
  readonly isPriority?: boolean | undefined;
  readonly sizes?: string | undefined;
  readonly width?: number | string | undefined;
  readonly height?: number | string | undefined;
  readonly className?: string | undefined;
  readonly containerClassName?: string | undefined;
}

export const Image = ({
  src,
  alt,
  fallbackSrc,
  isPriority = false,
  fit = 'cover',
  aspectRatio = 'auto',
  isFill = false,
  isStage = false,
  sizes,
  width,
  height,
  className,
  containerClassName,
  decoding = 'async',
  onError,
  ...rest
}: IImageProps) => {
  const resolvedFallback = fallbackSrc ?? DEFAULT_IMAGE_FALLBACK_DATA_URI;
  const resolveSource = useImageSource();
  const imageRef = useRef<HTMLImageElement>(null);
  const [currentSrc, setCurrentSrc] = useState<string>(() => getOptimizedImageUrl(src, resolvedFallback));
  // A picture that cannot be resized is tried as it is before the next address.
  const [isResizable, setIsResizable] = useState(true);
  const resolved = isResizable ? resolveSource(currentSrc, sizes) : { src: currentSrc };
  const isResized = resolved.src !== currentSrc;

  useEffect(() => {
    setCurrentSrc(getOptimizedImageUrl(src, resolvedFallback));
    setIsResizable(true);
  }, [src, resolvedFallback]);

  const tryNextSource = () => {
    if (isResized) {
      setIsResizable(false);
      return;
    }
    const trimmedOriginal = src?.trim() ?? '';
    const canRetryOriginal =
      trimmedOriginal.length > 0 &&
      currentSrc !== trimmedOriginal &&
      currentSrc !== resolvedFallback &&
      currentSrc !== DEFAULT_IMAGE_FALLBACK_DATA_URI;

    if (canRetryOriginal) {
      setCurrentSrc(trimmedOriginal);
    } else if (currentSrc !== resolvedFallback) {
      setCurrentSrc(resolvedFallback);
    } else if (currentSrc !== DEFAULT_IMAGE_FALLBACK_DATA_URI) {
      setCurrentSrc(DEFAULT_IMAGE_FALLBACK_DATA_URI);
    }
  };

  // A picture of the server's HTML can fail before React listens, and that error does not come again.
  useEffect(() => {
    const image = imageRef.current;
    if (image !== null && image.complete && image.naturalWidth === 0 && image.currentSrc !== '') {
      tryNextSource();
    }
    // Only once: every later failure reaches `onError`.
  }, []);

  const handleImageError = (event: SyntheticEvent<HTMLImageElement>) => {
    tryNextSource();
    onError?.(event);
  };

  const isFilled = Boolean(isFill);
  const isStaged = Boolean(isStage);
  const hasContainer = typeof containerClassName === 'string' && containerClassName.trim().length > 0;
  const shouldWrapContainer = isStaged || hasContainer;

  const imgElement = (
    <img
      ref={imageRef}
      src={resolved.src}
      srcSet={resolved.srcSet}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      loading={isPriority ? 'eager' : 'lazy'}
      fetchPriority={isPriority ? 'high' : undefined}
      decoding={decoding}
      onError={handleImageError}
      className={cn(
        imageVariants({
          fit,
          aspectRatio: shouldWrapContainer && isFilled ? 'auto' : aspectRatio,
          isFill: isFilled,
          isStage: shouldWrapContainer ? false : isStaged,
        }),
        className,
      )}
      {...rest}
    />
  );

  if (shouldWrapContainer) {
    return (
      <div
        className={cn(
          'relative overflow-hidden',
          isStaged && 'bg-[#eaf0f5] dark:bg-store-card',
          aspectRatio === 'square' && 'aspect-square',
          aspectRatio === 'fourThree' && 'aspect-[4/3]',
          aspectRatio === 'wide' && 'aspect-video',
          containerClassName,
        )}
      >
        {imgElement}
      </div>
    );
  }

  return imgElement;
};
