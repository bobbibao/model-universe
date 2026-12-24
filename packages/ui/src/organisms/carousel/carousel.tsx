'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import Autoplay from 'embla-carousel-autoplay';
import useEmblaCarousel from 'embla-carousel-react';
import {
  Children,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type JSX,
  type ReactNode,
} from 'react';
import { Icon, type IconName } from '../../atoms/icon';
import { Image } from '../../atoms/image';
import { Skeleton } from '../../atoms/skeleton';
import { useCountdown } from '../../hooks/use-countdown';
import { useMotionPause } from '../../hooks/use-motion-pause';
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';

interface ICarouselStyle extends CSSProperties {
  '--autoplay'?: string;
  '--slide'?: string;
  '--gap'?: string;
}

interface ITickerStyle extends CSSProperties {
  '--ticker-duration'?: string;
}

export const carouselVariants = cva('mu-carousel relative', {
  variants: {
    arrowPlacement: {
      outside: '',
      /** Beside the dots, for slides whose text and buttons reach the edges. */
      below: '',
    },
  },
  defaultVariants: {
    arrowPlacement: 'outside',
  },
});

const CAROUSEL_LABELS = {
  vi: { previous: 'Trang trước', next: 'Trang sau', page: 'Trang' },
  en: { previous: 'Previous page', next: 'Next page', page: 'Page' },
} as const satisfies Record<UiLocale, object>;

export interface ICarouselProps extends VariantProps<typeof carouselVariants> {
  readonly children: ReactNode;
  readonly label: string;
  readonly className?: string | undefined;
  readonly viewportClassName?: string | undefined;
  readonly trackClassName?: string | undefined;
  readonly slideClassName?: string | undefined;
  readonly autoplayMs?: number | undefined;
  readonly isLoop?: boolean | undefined;
  readonly shouldShowDots?: boolean | undefined;
  readonly shouldShowArrows?: boolean | undefined;
  readonly isDragFree?: boolean | undefined;
  readonly slideBasis?: string | undefined;
  readonly gap?: string | undefined;
  readonly locale?: UiLocale | undefined;
  readonly previousLabel?: string | undefined;
  readonly nextLabel?: string | undefined;
  readonly slideLabel?: ((index: number, total: number) => string) | undefined;
  readonly dotLabel?: ((index: number) => string) | undefined;
  readonly onSelectSlide?: ((index: number) => void) | undefined;
}

const ARROW_BASE_CLASS =
  'grid h-11 w-11 min-h-11 min-w-11 cursor-pointer place-items-center rounded-full border border-ivory-line bg-white/95 text-ink shadow-mu-sm transition-[opacity,transform,background-color] duration-200 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-0 dark:border-strokedark dark:bg-boxdark/95 dark:text-white dark:hover:bg-boxdark';

const ARROW_OUTSIDE_CLASS = 'absolute top-1/2 z-10 -translate-y-1/2';

export const Carousel = ({
  children,
  label,
  className,
  viewportClassName,
  trackClassName,
  slideClassName,
  autoplayMs,
  isLoop = false,
  shouldShowDots = true,
  shouldShowArrows = true,
  isDragFree = false,
  slideBasis,
  gap,
  arrowPlacement = 'outside',
  locale = 'vi',
  previousLabel = CAROUSEL_LABELS[locale].previous,
  nextLabel = CAROUSEL_LABELS[locale].next,
  slideLabel,
  dotLabel,
  onSelectSlide,
}: ICarouselProps): JSX.Element => {
  const isReducedMotion = usePrefersReducedMotion();
  const [isMotionPaused] = useMotionPause();
  const isAutoplayActive = typeof autoplayMs === 'number' && autoplayMs > 0 && !isReducedMotion && !isMotionPaused;

  const plugins = useMemo(
    () =>
      isAutoplayActive
        ? [
            Autoplay({
              delay: autoplayMs,
              stopOnInteraction: false,
              stopOnMouseEnter: true,
              stopOnFocusIn: true,
            }),
          ]
        : [],
    [autoplayMs, isAutoplayActive],
  );

  const [viewportRef, emblaApi] = useEmblaCarousel(
    {
      loop: isLoop,
      align: 'start',
      dragFree: isDragFree,
      containScroll: 'trimSnaps',
    },
    plugins,
  );

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [snapPoints, setSnapPoints] = useState<readonly number[]>([]);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const syncCarouselState = useCallback(() => {
    if (!emblaApi) {
      return;
    }
    const currentSnap = emblaApi.selectedScrollSnap();
    setSelectedIndex(currentSnap);
    setSnapPoints(emblaApi.scrollSnapList());
    setCanScrollPrev(emblaApi.canScrollPrev());
    setCanScrollNext(emblaApi.canScrollNext());
    onSelectSlide?.(currentSnap);
  }, [emblaApi, onSelectSlide]);

  useEffect(() => {
    if (!emblaApi) {
      return;
    }
    syncCarouselState();
    emblaApi.on('select', syncCarouselState);
    emblaApi.on('reInit', syncCarouselState);
    return () => {
      emblaApi.off('select', syncCarouselState);
      emblaApi.off('reInit', syncCarouselState);
    };
  }, [emblaApi, syncCarouselState]);

  const slides = Children.toArray(children);

  const rootStyle: ICarouselStyle | undefined = useMemo(() => {
    const nextStyle: ICarouselStyle = {};
    let hasCustomProp = false;
    if (typeof autoplayMs === 'number' && autoplayMs > 0) {
      nextStyle['--autoplay'] = `${autoplayMs}ms`;
      hasCustomProp = true;
    }
    if (slideBasis !== undefined) {
      nextStyle['--slide'] = slideBasis;
      hasCustomProp = true;
    }
    if (gap !== undefined) {
      nextStyle['--gap'] = gap;
      hasCustomProp = true;
    }
    return hasCustomProp ? nextStyle : undefined;
  }, [autoplayMs, gap, slideBasis]);

  const hasMultipleSnaps = snapPoints.length > 1;
  const isArrowsBelow = arrowPlacement === 'below';
  const hasArrows = shouldShowArrows && hasMultipleSnaps;
  const hasDots = shouldShowDots && hasMultipleSnaps;

  const previousArrow = (
    <button
      type="button"
      aria-label={previousLabel}
      disabled={!canScrollPrev}
      onClick={() => {
        emblaApi?.scrollPrev();
      }}
      className={cn(ARROW_BASE_CLASS, !isArrowsBelow && [ARROW_OUTSIDE_CLASS, 'left-2 sm:-left-3.5'])}
    >
      <Icon name="chevron-left" size={18} strokeWidth={2} />
    </button>
  );
  const nextArrow = (
    <button
      type="button"
      aria-label={nextLabel}
      disabled={!canScrollNext}
      onClick={() => {
        emblaApi?.scrollNext();
      }}
      className={cn(ARROW_BASE_CLASS, !isArrowsBelow && [ARROW_OUTSIDE_CLASS, 'right-2 sm:-right-3.5'])}
    >
      <Icon name="chevron-right" size={18} strokeWidth={2} />
    </button>
  );

  return (
    <div
      className={cn(carouselVariants({ arrowPlacement }), isAutoplayActive && 'is-autoplay', className)}
      style={rootStyle}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      data-autoplay={isAutoplayActive ? 'true' : 'false'}
      data-reduced-motion={isReducedMotion ? 'true' : 'false'}
    >
      <div className={cn('overflow-hidden', viewportClassName)} ref={viewportRef}>
        <div className={cn('flex touch-pan-y [margin-left:calc(var(--gap,16px)*-1)]', trackClassName)}>
          {slides.map((slide, index) => (
            <div
              key={index}
              role="group"
              aria-roledescription="slide"
              aria-label={slideLabel ? slideLabel(index, slides.length) : `${index + 1} / ${slides.length}`}
              className={cn(
                'min-w-0 shrink-0 grow-0 [flex-basis:var(--slide,100%)] [padding-left:var(--gap,16px)]',
                slideClassName,
              )}
            >
              {slide}
            </div>
          ))}
        </div>
      </div>

      {hasArrows && !isArrowsBelow ? (
        <>
          {previousArrow}
          {nextArrow}
        </>
      ) : null}

      {hasDots || (hasArrows && isArrowsBelow) ? (
        <div className="mt-3.5 flex items-center justify-center gap-1">
          {hasArrows && isArrowsBelow ? previousArrow : null}
          {hasDots
            ? snapPoints.map((_, index) => {
                const isActive = index === selectedIndex;
                return (
                  <button
                    type="button"
                    key={isActive ? `active-${selectedIndex}` : index}
                    aria-label={dotLabel ? dotLabel(index) : `${CAROUSEL_LABELS[locale].page} ${index + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => {
                      emblaApi?.scrollTo(index);
                    }}
                    className="inline-flex min-h-11 min-w-7 cursor-pointer items-center justify-center rounded-full px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'block h-2 rounded-full transition-[width,background-color] duration-300',
                        isActive
                          ? 'mu-carousel-dot-active w-[26px] bg-ink dark:bg-white'
                          : 'w-2 bg-field dark:bg-navy-700',
                        isActive && isAutoplayActive && 'is-autoplay',
                      )}
                    />
                  </button>
                );
              })
            : null}
          {hasArrows && isArrowsBelow ? nextArrow : null}
        </div>
      ) : null}
    </div>
  );
};

export const BANNER_TONES = ['light', 'sale'] as const;
export type BannerTone = (typeof BANNER_TONES)[number];

export interface IBannerLinkRenderProps {
  readonly href: string;
  readonly className: string;
  readonly title?: string | undefined;
  readonly children: ReactNode;
}

export interface IBannerSlideAction {
  readonly label: string;
  readonly href?: string | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly iconName?: IconName | undefined;
}

export interface IBannerSlidePhoto {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly href?: string | undefined;
  readonly title?: string | undefined;
}

export interface IBannerSlide {
  readonly id: string;
  readonly tone?: BannerTone | undefined;
  readonly headingLevel?: 'h1' | 'h2' | undefined;
  readonly kicker?: ReactNode | undefined;
  readonly kickerIconName?: IconName | undefined;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly extraContent?: ReactNode | undefined;
  readonly countdownEndsAt?: string | Date | null | undefined;
  readonly countdownLabel?: string | undefined;
  readonly primaryAction?: IBannerSlideAction | undefined;
  readonly secondaryAction?: IBannerSlideAction | undefined;
  readonly href?: string | undefined;
  readonly photos?: readonly IBannerSlidePhoto[] | undefined;
}

export interface IBannerCarouselProps {
  readonly slides: readonly IBannerSlide[];
  readonly label?: string | undefined;
  readonly autoplayMs?: number | undefined;
  readonly isLoop?: boolean | undefined;
  readonly shouldShowDots?: boolean | undefined;
  readonly shouldShowArrows?: boolean | undefined;
  readonly renderLink?: ((props: IBannerLinkRenderProps) => ReactNode) | undefined;
  readonly locale?: UiLocale | undefined;
  readonly className?: string | undefined;
}

const renderRouterAgnosticLink = (
  props: IBannerLinkRenderProps,
  renderLink?: (linkProps: IBannerLinkRenderProps) => ReactNode,
): ReactNode => {
  if (renderLink !== undefined) {
    return renderLink(props);
  }
  return (
    <a href={props.href} className={props.className} title={props.title}>
      {props.children}
    </a>
  );
};

interface IBannerClockProps {
  readonly endsAt: string | Date;
  readonly label?: string | undefined;
  readonly isSaleTone: boolean;
}

const BannerClock = ({ endsAt, label, isSaleTone }: IBannerClockProps): JSX.Element | null => {
  const countdown = useCountdown(endsAt);
  if (!countdown) {
    return null;
  }
  const parts = countdown.clock.split(':');
  const pillClass = isSaleTone ? 'bg-white text-navy-950' : 'bg-navy-950 text-white dark:bg-white dark:text-navy-950';

  return (
    <span className="inline-flex items-center gap-1 text-sm" data-slot="banner-countdown">
      {label !== undefined ? (
        <small className={cn('mr-1 text-sm', isSaleTone ? 'text-white/75' : 'text-muted dark:text-store-muted')}>
          {label}
        </small>
      ) : null}
      {countdown.days > 0 ? (
        <b className={cn('min-w-9 rounded-md px-1.5 py-1 text-center text-[15px] font-medium tabular-nums', pillClass)}>
          {countdown.days}d
        </b>
      ) : null}
      {parts.map((part, index) => (
        <b
          key={index}
          className={cn('min-w-9 rounded-md px-1.5 py-1 text-center text-[15px] font-medium tabular-nums', pillClass)}
        >
          {part}
        </b>
      ))}
    </span>
  );
};

interface IBannerCollageProps {
  readonly photos: readonly IBannerSlidePhoto[];
  readonly isPriority: boolean;
  readonly renderLink?: ((props: IBannerLinkRenderProps) => ReactNode) | undefined;
}

const BannerCollage = ({ photos, isPriority, renderLink }: IBannerCollageProps): JSX.Element | null => {
  const shownPhotos = photos.slice(0, 3);
  if (shownPhotos.length === 0) {
    return null;
  }
  const count = shownPhotos.length;

  return (
    <div
      data-count={String(count)}
      className={cn(
        'grid min-h-[260px] gap-3 self-stretch sm:min-h-[372px]',
        count === 1 && 'grid-cols-1 grid-rows-1',
        count === 2 && 'grid-cols-2 grid-rows-1',
        count === 3 && 'grid-cols-[1.4fr_1fr] grid-rows-2',
      )}
    >
      {shownPhotos.map((photo, index) => {
        const photoClass = cn(
          'group relative block overflow-hidden rounded-card bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:bg-navy-900',
          count === 3 && index === 0 && 'row-span-2',
        );
        const imageNode = (
          <Image
            src={photo.src}
            alt={photo.alt}
            isFill
            fit={count === 1 ? 'contain' : 'cover'}
            isPriority={isPriority && index === 0}
            sizes={index === 0 ? '(min-width: 1024px) 26vw, 60vw' : '(min-width: 1024px) 14vw, 30vw'}
            className="transition-transform duration-500 ease-mu group-hover:scale-[1.025]"
          />
        );

        if (photo.href !== undefined) {
          return (
            <div key={photo.id} className={cn('contents')}>
              {renderRouterAgnosticLink(
                {
                  href: photo.href,
                  className: photoClass,
                  title: photo.title ?? photo.alt,
                  children: imageNode,
                },
                renderLink,
              )}
            </div>
          );
        }

        return (
          <div key={photo.id} className={photoClass} title={photo.title ?? photo.alt}>
            {imageNode}
          </div>
        );
      })}
    </div>
  );
};

interface IBannerActionButtonProps {
  readonly action: IBannerSlideAction;
  readonly isPrimary: boolean;
  readonly isSaleTone: boolean;
  readonly renderLink?: ((props: IBannerLinkRenderProps) => ReactNode) | undefined;
}

const BannerActionControl = ({ action, isPrimary, isSaleTone, renderLink }: IBannerActionButtonProps): JSX.Element => {
  const actionClass = cn(
    'group/cta inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control border px-5 text-base font-medium transition duration-150 ease-mu hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
    isPrimary && !isSaleTone && 'border-navy-900 bg-brand text-white hover:bg-brand-deep dark:border-brand-glow',
    isPrimary && isSaleTone && 'border-white bg-white text-navy-950 hover:bg-fill',
    !isPrimary &&
      !isSaleTone &&
      'border-line-strong bg-surface text-ink hover:border-brand-deep dark:border-form-strokedark dark:bg-boxdark dark:text-white',
    !isPrimary && isSaleTone && 'border-white/35 bg-transparent text-white hover:border-white hover:bg-white/10',
  );

  const content = (
    <>
      <span>{action.label}</span>
      {action.iconName !== undefined ? (
        <Icon
          name={action.iconName}
          size={16}
          className="transition-transform duration-150 ease-mu group-hover/cta:translate-x-[3px]"
        />
      ) : null}
    </>
  );

  if (action.href !== undefined) {
    return (
      <span className="inline-flex">
        {renderRouterAgnosticLink({ href: action.href, className: actionClass, children: content }, renderLink)}
      </span>
    );
  }

  return (
    <button type="button" onClick={action.onClick} className={actionClass}>
      {content}
    </button>
  );
};

export const BannerCarousel = ({
  slides,
  label = 'Khuyến mãi nổi bật',
  autoplayMs = 6000,
  isLoop,
  shouldShowDots = true,
  shouldShowArrows = true,
  renderLink,
  locale,
  className,
}: IBannerCarouselProps): JSX.Element | null => {
  if (slides.length === 0) {
    return null;
  }

  const isLoopEnabled = isLoop ?? slides.length > 1;

  return (
    <Carousel
      label={label}
      autoplayMs={autoplayMs}
      isLoop={isLoopEnabled}
      shouldShowDots={shouldShowDots}
      shouldShowArrows={shouldShowArrows}
      slideBasis="100%"
      gap="0px"
      arrowPlacement="below"
      locale={locale}
      className={className}
    >
      {slides.map((slide, slideIndex) => {
        const isSaleTone = slide.tone === 'sale';
        const hasPhotos = slide.photos !== undefined && slide.photos.length > 0;
        const HeadingTag = slide.headingLevel === 'h1' ? 'h1' : 'h2';
        const hasInteractiveActions = slide.primaryAction !== undefined || slide.secondaryAction !== undefined;
        const shouldWrapCopyAsLink = slide.href !== undefined && !hasInteractiveActions;

        const copyBody = (
          <>
            {slide.kicker !== undefined ? (
              <span
                className={cn(
                  'inline-flex items-center gap-2 text-sm font-medium',
                  isSaleTone ? 'text-brand-glow' : 'text-brand-deep dark:text-brand-glow',
                )}
              >
                {slide.kickerIconName !== undefined ? <Icon name={slide.kickerIconName} size={16} /> : null}
                {slide.kicker}
              </span>
            ) : null}

            <HeadingTag
              className={cn(
                'max-w-[17ch] text-balance text-[clamp(28px,3.4vw,50px)] font-medium leading-[1.08] tracking-[-0.03em]',
                isSaleTone ? 'text-white' : 'text-navy-950 dark:text-white',
              )}
            >
              {slide.title}
            </HeadingTag>

            {slide.description !== undefined ? (
              <p
                className={cn(
                  'max-w-[44ch] text-base leading-relaxed sm:text-[17px]',
                  isSaleTone ? 'text-white/75' : 'text-muted dark:text-store-muted',
                )}
              >
                {slide.description}
              </p>
            ) : null}

            {slide.extraContent}

            {slide.countdownEndsAt !== undefined && slide.countdownEndsAt !== null ? (
              <BannerClock endsAt={slide.countdownEndsAt} label={slide.countdownLabel} isSaleTone={isSaleTone} />
            ) : null}

            {hasInteractiveActions ? (
              <div className="mt-2 flex flex-wrap gap-3">
                {slide.primaryAction !== undefined ? (
                  <BannerActionControl
                    action={slide.primaryAction}
                    isPrimary
                    isSaleTone={isSaleTone}
                    renderLink={renderLink}
                  />
                ) : null}
                {slide.secondaryAction !== undefined ? (
                  <BannerActionControl
                    action={slide.secondaryAction}
                    isPrimary={false}
                    isSaleTone={isSaleTone}
                    renderLink={renderLink}
                  />
                ) : null}
              </div>
            ) : null}
          </>
        );

        const copyClass =
          'grid content-center justify-items-start gap-4 py-4 sm:py-6 sm:pl-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

        return (
          <div
            key={slide.id}
            data-tone={slide.tone ?? 'light'}
            className={cn(
              'grid h-full min-h-[360px] items-center gap-6 overflow-hidden rounded-panel border p-5 sm:min-h-[420px] sm:gap-8 sm:p-6',
              hasPhotos ? 'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]' : 'grid-cols-1',
              isSaleTone
                ? 'border-navy-950 bg-navy-950 text-white'
                : 'border-line bg-surface text-ink dark:border-strokedark dark:bg-boxdark dark:text-white',
            )}
          >
            {shouldWrapCopyAsLink ? (
              renderRouterAgnosticLink({ href: slide.href, className: copyClass, children: copyBody }, renderLink)
            ) : (
              <div className={copyClass}>{copyBody}</div>
            )}

            {hasPhotos ? (
              <BannerCollage photos={slide.photos} isPriority={slideIndex === 0} renderLink={renderLink} />
            ) : null}
          </div>
        );
      })}
    </Carousel>
  );
};

export interface ISlidingShelfProps {
  readonly title: string;
  readonly note?: string | undefined;
  readonly aside?: ReactNode | undefined;
  readonly moreLabel?: string | undefined;
  readonly moreHref?: string | undefined;
  readonly moreAction?: ReactNode | undefined;
  readonly renderLink?: ((props: IBannerLinkRenderProps) => ReactNode) | undefined;
  readonly items?: readonly ReactNode[] | undefined;
  readonly itemKeys?: readonly string[] | undefined;
  readonly isLoading?: boolean | undefined;
  readonly skeletonCount?: number | undefined;
  readonly autoplayMs?: number | undefined;
  readonly isLoop?: boolean | undefined;
  readonly slideBasis?: string | undefined;
  readonly gap?: string | undefined;
  readonly arrowPlacement?: ICarouselProps['arrowPlacement'];
  readonly locale?: UiLocale | undefined;
  readonly className?: string | undefined;
}

const DEFAULT_SHELF_SLIDE_VARS =
  '[--slide:74%] sm:[--slide:46%] md:[--slide:33.3333%] lg:[--slide:25%] xl:[--slide:20%] 2xl:[--slide:16.6666%]';

export const SlidingShelf = ({
  title,
  note,
  aside,
  moreLabel = 'Xem tất cả',
  moreHref,
  moreAction,
  renderLink,
  items,
  itemKeys,
  isLoading = false,
  skeletonCount = 5,
  autoplayMs = 4200,
  isLoop,
  slideBasis,
  gap = '20px',
  arrowPlacement,
  locale,
  className,
}: ISlidingShelfProps): JSX.Element | null => {
  const itemList = items ?? [];
  if (!isLoading && itemList.length === 0) {
    return null;
  }

  const isLoopEnabled = isLoop ?? itemList.length > 5;
  const moreLinkClass =
    'group inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-[15px] font-medium text-ink underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-150 ease-mu hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-white';

  return (
    <section className={cn('w-full', className)}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[clamp(24px,2.2vw,30px)] font-medium leading-[1.15] tracking-[-0.02em] text-navy-950 dark:text-white">
            {title}
          </h2>
          {note !== undefined ? (
            <p className="mt-2 text-[15px] leading-relaxed text-muted dark:text-store-muted">{note}</p>
          ) : null}
        </div>
        {aside}
        {moreAction !== undefined
          ? moreAction
          : moreHref !== undefined
            ? renderRouterAgnosticLink(
                {
                  href: moreHref,
                  className: moreLinkClass,
                  children: (
                    <>
                      <span>{moreLabel}</span>
                      <Icon
                        name="arrow"
                        size={14}
                        className="transition-transform duration-150 ease-mu group-hover:translate-x-[3px]"
                      />
                    </>
                  ),
                },
                renderLink,
              )
            : null}
      </header>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-5" aria-busy="true">
          {Array.from({ length: skeletonCount }, (_, index) => (
            <Skeleton key={index} shape="card" className="aspect-[0.62] w-full" />
          ))}
        </div>
      ) : (
        <Carousel
          label={title}
          autoplayMs={autoplayMs}
          isLoop={isLoopEnabled}
          shouldShowDots={false}
          slideBasis={slideBasis}
          gap={gap}
          arrowPlacement={arrowPlacement}
          locale={locale}
          viewportClassName="pt-1 pb-2"
          className={cn(slideBasis === undefined && DEFAULT_SHELF_SLIDE_VARS)}
        >
          {itemList.map((item, index) => {
            const itemKey = itemKeys?.[index] ?? String(index);
            return (
              <div key={itemKey} className="h-full min-w-0">
                {item}
              </div>
            );
          })}
        </Carousel>
      )}
    </section>
  );
};

export interface IAnnouncementTickerItem {
  readonly id?: string | undefined;
  readonly iconName?: IconName | undefined;
  readonly text: ReactNode;
}

export interface IAnnouncementTickerProps {
  readonly items: readonly IAnnouncementTickerItem[];
  readonly ariaLabel: string;
  readonly pauseLabel?: string | undefined;
  readonly playLabel?: string | undefined;
  readonly durationSeconds?: number | undefined;
  readonly className?: string | undefined;
}

/** Runs across the top of every page, and holds the button that stops all that moves on it by itself. */
export const AnnouncementTicker = ({
  items,
  ariaLabel,
  pauseLabel = 'Dừng chuyển động',
  playLabel = 'Tiếp tục chuyển động',
  durationSeconds,
  className,
}: IAnnouncementTickerProps): JSX.Element | null => {
  const isReducedMotion = usePrefersReducedMotion();
  const [isMotionPaused, setIsMotionPaused] = useMotionPause();

  if (items.length === 0) {
    return null;
  }

  const trackStyle: ITickerStyle | undefined =
    typeof durationSeconds === 'number' && durationSeconds > 0
      ? { '--ticker-duration': `${durationSeconds}s` }
      : undefined;

  const renderGroup = (isDuplicate: boolean): JSX.Element => (
    <div
      className={cn('flex', isReducedMotion && 'flex-wrap justify-center')}
      aria-hidden={isDuplicate ? 'true' : undefined}
    >
      {items.map((item, index) => (
        <span
          key={item.id ?? `${isDuplicate ? 'dup' : 'item'}-${index}`}
          className="inline-flex items-center gap-2 px-8 py-2.5 text-[13px] leading-5 whitespace-nowrap text-muted dark:text-store-muted"
        >
          {item.iconName !== undefined ? (
            <Icon name={item.iconName} size={15} className="text-navy-300 dark:text-navy-300" />
          ) : null}
          <span>{item.text}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      data-reduced-motion={isReducedMotion ? 'true' : 'false'}
      className={cn('mu-ticker relative dark:border-strokedark dark:bg-boxdark', className)}
    >
      <div
        // What does not run any more is read by scrolling.
        {...(isMotionPaused && !isReducedMotion && { tabIndex: 0, role: 'group', 'aria-label': ariaLabel })}
        className={cn(isMotionPaused && !isReducedMotion && 'overflow-x-auto pr-11 no-scrollbar')}
      >
        <div
          className={cn(
            'mu-ticker-track',
            isReducedMotion && 'w-full flex-wrap justify-center !animate-none',
            isMotionPaused && '!animate-none',
          )}
          style={trackStyle}
        >
          {renderGroup(false)}
          {isReducedMotion || isMotionPaused ? null : renderGroup(true)}
        </div>
      </div>
      {isReducedMotion ? null : (
        <button
          type="button"
          aria-label={isMotionPaused ? playLabel : pauseLabel}
          title={isMotionPaused ? playLabel : pauseLabel}
          onClick={() => {
            setIsMotionPaused(!isMotionPaused);
          }}
          className="absolute inset-y-0 right-0 inline-flex w-11 cursor-pointer items-center justify-center border-l border-line bg-surface text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand dark:border-strokedark dark:bg-boxdark dark:text-store-muted"
        >
          <Icon name={isMotionPaused ? 'play' : 'pause'} size={15} />
        </button>
      )}
    </div>
  );
};
