'use client';

import { useTranslations } from 'next-intl';
import { Children, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';

export interface ICarouselProps {
  readonly children: ReactNode;
  readonly label: string;
  /** Sets the width of a slide for each width of the window, as `--slide`. */
  readonly className?: string;
  readonly autoplayMs?: number;
  readonly isLoop?: boolean;
  readonly hasDots?: boolean;
  readonly hasArrows?: boolean;
  readonly isDragFree?: boolean;
}

/** Swiped by hand or with arrows; it moves by itself only when asked to, and not for people who want less motion. */
export const Carousel = ({
  children,
  label,
  className = '',
  autoplayMs,
  isLoop = false,
  hasDots = true,
  hasArrows = true,
  isDragFree = false,
}: ICarouselProps) => {
  const t = useTranslations('common');
  // Read after mount so the server and the first client render agree.
  const [isStill, setIsStill] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsStill(globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Measured once the page stands. Safari has no idle callback.
    if ('requestIdleCallback' in globalThis) {
      const handle = requestIdleCallback(
        () => {
          setIsMounted(true);
        },
        { timeout: 500 },
      );
      return () => {
        cancelIdleCallback(handle);
      };
    }
    const timer = setTimeout(() => {
      setIsMounted(true);
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const [viewport, api] = useEmblaCarousel(
    { loop: isLoop, align: 'start', dragFree: isDragFree, containScroll: 'trimSnaps', active: isMounted },
    autoplayMs && !isStill
      ? [
          Autoplay({
            delay: autoplayMs,
            stopOnInteraction: false,
            stopOnMouseEnter: true,
            rootNode: (emblaRoot) => emblaRoot.parentElement ?? emblaRoot,
          }),
        ]
      : [],
  );
  const [selected, setSelected] = useState(0);
  const [snaps, setSnaps] = useState<number[]>([]);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const sync = useCallback(() => {
    if (!api) return;
    setSelected(api.selectedScrollSnap());
    setSnaps(api.scrollSnapList());
    setCanPrev(api.canScrollPrev());
    setCanNext(api.canScrollNext());
  }, [api]);
  useEffect(() => {
    if (!api) return;
    let animId: number;
    const rafSync = () => {
      animId = requestAnimationFrame(sync);
    };
    rafSync();
    api.on('select', sync).on('reInit', rafSync);
    return () => {
      cancelAnimationFrame(animId);
      api.off('select', sync).off('reInit', rafSync);
    };
  }, [api, sync]);
  const slides = Children.toArray(children);
  // Reserve the dot strip from SSR/first paint so it does not push content down once Embla mounts.
  const dotCount = snaps.length > 0 ? snaps.length : slides.length;
  return (
    <div
      className={`carousel ${className}${autoplayMs && !isStill ? ' is-autoplay' : ''}`}
      style={autoplayMs ? ({ '--autoplay': `${autoplayMs}ms` } as CSSProperties) : undefined}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div className="carousel-viewport" ref={viewport}>
        <div className="carousel-track">
          {slides.map((slide, index) => (
            <div
              className="carousel-slide"
              key={index}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} / ${slides.length}`}
            >
              {slide}
            </div>
          ))}
        </div>
      </div>
      {hasArrows && snaps.length > 1 && (
        <>
          <button
            type="button"
            className="carousel-arrow is-prev"
            aria-label={t('previous')}
            disabled={!canPrev}
            onClick={() => api?.scrollPrev()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            className="carousel-arrow is-next"
            aria-label={t('next')}
            disabled={!canNext}
            onClick={() => api?.scrollNext()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </>
      )}
      {hasDots && dotCount > 1 && (
        <div className="carousel-dots">
          {Array.from({ length: dotCount }, (_, index) => (
            <button
              type="button"
              key={index === selected ? `active-${selected}` : index}
              className={index === selected ? 'is-active' : ''}
              aria-label={t('slide', { number: index + 1 })}
              aria-current={index === selected}
              onClick={() => api?.scrollTo(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
