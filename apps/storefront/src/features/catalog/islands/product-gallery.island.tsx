'use client';

import { useTranslations } from 'next-intl';
import { type TouchEvent, useEffect, useRef, useState } from 'react';
import { LineIcon } from '@/components/line-icon';
import { Modal } from '@/components/modal';
import { ProductImage } from '@/components/product-image';
import { ProductStage } from '@/components/product-stage';

const MIN_SWIPE_PX = 40;
/** Below this a finger that moves sideways means to scroll. */
const MIN_SLOPE = 1.5;

export interface IProductGalleryIslandProps {
  readonly images: readonly string[];
  readonly alt: string;
  readonly isSoldOut: boolean;
}

/** A sideways swipe turns to the next photo; the tap that ends it is no wish to enlarge one. */
const useSwipe = (move: (step: number) => void) => {
  const start = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const hasSwiped = useRef(false);
  return {
    takeSwipe: (): boolean => {
      const isSwipe = hasSwiped.current;
      hasSwiped.current = false;
      return isSwipe;
    },
    handlers: {
      onTouchStart: ({ touches }: TouchEvent) => {
        const touch = touches[0];
        start.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        hasSwiped.current = false;
      },
      onTouchEnd: ({ changedTouches }: TouchEvent) => {
        const from = start.current;
        const touch = changedTouches[0];
        start.current = null;
        if (!from || !touch) return;
        const dx = touch.clientX - from.x;
        if (Math.abs(dx) < MIN_SWIPE_PX || Math.abs(dx) < Math.abs(touch.clientY - from.y) * MIN_SLOPE) return;
        hasSwiped.current = true;
        move(dx < 0 ? 1 : -1);
      },
    },
  };
};

/** The photos of the chosen one. The page gives it a `key`, so that another one begins at its first photo. */
export const ProductGalleryIsland = ({ images, alt, isSoldOut }: IProductGalleryIslandProps) => {
  const t = useTranslations('catalog');
  const tUx = useTranslations('commerceUX');
  const tPhotos = useTranslations('experience');
  const [index, setIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const count = images.length;
  const hasPhoto = count > 0;
  const hasSeveral = count > 1;
  const photo = images[index] ?? '';
  const move = (step: number): void => {
    setIndex((current) => (current + step + count) % count);
  };
  const { handlers, takeSwipe } = useSwipe(move);
  const swipe = hasSeveral ? handlers : {};

  useEffect(() => {
    if (!isZoomed) return undefined;
    const turn = (event: KeyboardEvent): void => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      setIndex((current) => (current + step + count) % count);
    };
    document.addEventListener('keydown', turn);
    return () => {
      document.removeEventListener('keydown', turn);
    };
  }, [isZoomed, count]);

  const position = tPhotos('photoPosition', { current: index + 1, count });
  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      aria-label={tPhotos(step < 0 ? 'previousPhoto' : 'nextPhoto')}
      disabled={!hasSeveral}
      onClick={() => {
        move(step);
      }}
    >
      {step < 0 ? '←' : '→'}
    </button>
  );

  return (
    <div className="studio-gallery flex flex-col gap-4">
      {hasPhoto ? (
        <div className="studio-gallery-toolbar">
          <span>
            <LineIcon name="box" size={16} />
            {tPhotos('actualPhotos')}
          </span>
        </div>
      ) : null}
      <button
        type="button"
        className={`product-gallery-expand ${isSoldOut ? 'is-soldout' : ''}`}
        aria-label={hasPhoto ? tUx('enlargePhoto') : alt}
        disabled={!hasPhoto}
        onClick={() => {
          if (!takeSwipe()) setIsZoomed(true);
        }}
        {...swipe}
      >
        <ProductStage
          src={photo}
          alt={alt}
          className={`studio-detail-stage ${isSoldOut ? 'is-soldout' : ''}`}
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
        />
        {isSoldOut ? (
          <div className="detail-stage-soldout-overlay" aria-hidden="true">
            <span className="detail-stage-soldout-badge">{t('soldOut')}</span>
          </div>
        ) : null}
        {hasPhoto ? (
          <span className="product-gallery-expand-label">
            <LineIcon name="search" size={16} />
            {tUx('enlargePhoto')}
          </span>
        ) : null}
      </button>
      {hasSeveral ? (
        <>
          <div className="studio-gallery-controls">
            <span aria-live="polite">{position}</span>
            <div>
              {arrow(-1)}
              {arrow(1)}
            </div>
          </div>
          <div className="product-gallery-thumbnails">
            {images.map((image, place) => (
              <button
                type="button"
                key={image}
                onClick={() => {
                  setIndex(place);
                }}
                aria-label={t('photo', { number: place + 1 })}
                aria-pressed={place === index}
                className={`relative aspect-square overflow-hidden rounded border-2 bg-gray-2 dark:bg-store-card ${
                  place === index ? 'border-brand-hover' : 'border-transparent'
                }`}
              >
                <ProductImage src={image} alt={`${alt} · ${String(place + 1)}`} sizes="120px" />
              </button>
            ))}
          </div>
        </>
      ) : null}
      {isZoomed ? (
        <Modal
          title={tUx('enlargePhoto')}
          size="lg"
          onClose={() => {
            setIsZoomed(false);
          }}
        >
          <div className="product-gallery-lightbox">
            <div className="product-gallery-full" {...swipe}>
              <ProductImage src={photo} alt={`${alt} · ${String(index + 1)}`} sizes="(min-width: 768px) 720px, 100vw" />
            </div>
            <div className="product-gallery-lightbox-nav">
              {arrow(-1)}
              <span aria-live="polite">{position}</span>
              {arrow(1)}
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
};
