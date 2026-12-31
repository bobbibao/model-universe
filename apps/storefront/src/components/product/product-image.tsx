'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

const PRODUCT_IMAGE_PLACEHOLDER = '/images/store/product-placeholder.svg';

export interface IProductImageProps {
  readonly src?: string | null | undefined;
  readonly alt: string;
  readonly className?: string;
  readonly sizes?: string | undefined;
  readonly priority?: boolean | undefined;
}

// Automatically choose responsive format for remote CDNs (e.g. Shopee _tn.webp for thumbnails).
const optimizedUrl = (url?: string | null): string => {
  const clean = url?.trim();
  if (!clean) return PRODUCT_IMAGE_PLACEHOLDER;
  // Shopee CDN: append _tn.webp to return ~25KB WebP thumbnail instead of 500KB+ raw JPEG
  if (clean.includes('susercontent.com/file/') && !clean.includes('_tn')) {
    return `${clean}_tn.webp`;
  }
  return clean;
};

// Fills its (relatively positioned) parent. Images are served unoptimized by Next.js because uploads
// are served directly by Express static middleware and external CDNs are served directly without server overhead.
export const ProductImage = ({ src, alt, className = 'object-cover', sizes, priority = false }: IProductImageProps) => {
  const cleanSrc = src?.trim();
  const initialUrl = optimizedUrl(cleanSrc);
  const [currentSrc, setCurrentSrc] = useState(initialUrl);

  useEffect(() => {
    setCurrentSrc(optimizedUrl(cleanSrc));
  }, [cleanSrc]);

  const handleError = () => {
    // If the optimized CDN url failed, try original src before falling back to placeholder
    if (cleanSrc && currentSrc !== cleanSrc && currentSrc !== PRODUCT_IMAGE_PLACEHOLDER) {
      setCurrentSrc(cleanSrc);
    } else {
      setCurrentSrc(PRODUCT_IMAGE_PLACEHOLDER);
    }
  };

  return (
    <Image
      src={currentSrc}
      alt={alt}
      fill
      unoptimized
      sizes={sizes ?? '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw'}
      preload={priority}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      className={className}
      onError={handleError}
    />
  );
};
