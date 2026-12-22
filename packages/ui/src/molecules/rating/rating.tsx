'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type KeyboardEvent, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { formatCompactCount, type UiLocale } from '../../lib/format-vnd';

export const ratingVariants = cva('inline-flex items-center', {
  variants: {
    size: {
      sm: 'gap-1.5 text-xs',
      md: 'gap-2 text-sm',
      lg: 'gap-2.5 text-base',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

type RatingSize = NonNullable<VariantProps<typeof ratingVariants>['size']>;

const STAR_SIZE_CLASSES: Record<RatingSize, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
};

const STAR_PATH = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z';

const clampRating = (value: number, max: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(max, Math.max(0, value));
};

const formatScore = (value: number, locale: UiLocale): string =>
  value.toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export interface IRatingProps
  extends Omit<ComponentPropsWithRef<'div'>, 'children'>, VariantProps<typeof ratingVariants> {
  readonly value: number;
  readonly max?: number | undefined;
  readonly label: string;
  readonly locale?: UiLocale | undefined;
  readonly shouldShowValue?: boolean | undefined;
  readonly reviewCount?: number | undefined;
  readonly onValueChange?: ((rating: number) => void) | undefined;
  readonly starLabel?: ((star: number) => string) | undefined;
  readonly isDisabled?: boolean | undefined;
}

export const Rating = ({
  value,
  max = 5,
  label,
  locale = 'vi',
  size = 'md',
  shouldShowValue = false,
  reviewCount,
  onValueChange,
  starLabel,
  isDisabled = false,
  className,
  ...rest
}: IRatingProps) => {
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const radioButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const resolvedMax = Number.isFinite(max) && max >= 1 ? Math.floor(max) : 5;
  const resolvedSize: RatingSize = size ?? 'md';
  const clampedValue = clampRating(value, resolvedMax);
  const isInteractive = onValueChange !== undefined;
  const hasReviewCount = reviewCount !== undefined;
  const starSizeClass = STAR_SIZE_CLASSES[resolvedSize];
  const stars = Array.from({ length: resolvedMax }, (_, index) => index + 1);

  if (isInteractive) {
    const selectedStar = Math.round(clampedValue);
    const activePreviewStar = isDisabled ? selectedStar : (hoveredStar ?? selectedStar);
    const focusableStar = selectedStar >= 1 ? selectedStar : 1;

    const handleSelectStar = (star: number): void => {
      if (isDisabled) {
        return;
      }
      onValueChange(star);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentStar: number): void => {
      if (isDisabled) {
        return;
      }

      let nextStar: number;
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowUp':
          nextStar = Math.min(resolvedMax, currentStar + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowDown':
          nextStar = Math.max(1, currentStar - 1);
          break;
        case 'Home':
          nextStar = 1;
          break;
        case 'End':
          nextStar = resolvedMax;
          break;
        default:
          return;
      }

      event.preventDefault();
      onValueChange(nextStar);
      radioButtonRefs.current[nextStar - 1]?.focus();
    };

    return (
      <div className={cn(ratingVariants({ size: resolvedSize }), className)} {...rest}>
        <div
          role="radiogroup"
          aria-label={label}
          aria-disabled={isDisabled || undefined}
          className="inline-flex items-center"
          onMouseLeave={() => {
            setHoveredStar(null);
          }}
        >
          {stars.map((star) => {
            const isChecked = selectedStar === star;
            const isHighlighted = star <= activePreviewStar;
            const resolvedStarLabel = starLabel !== undefined ? starLabel(star) : `${star}/${resolvedMax}`;

            return (
              <button
                key={star}
                ref={(element) => {
                  radioButtonRefs.current[star - 1] = element;
                }}
                type="button"
                role="radio"
                aria-checked={isChecked}
                aria-label={resolvedStarLabel}
                tabIndex={isDisabled ? -1 : star === focusableStar ? 0 : -1}
                disabled={isDisabled}
                onClick={() => {
                  handleSelectStar(star);
                }}
                onMouseEnter={() => {
                  if (!isDisabled) {
                    setHoveredStar(star);
                  }
                }}
                onKeyDown={(event) => {
                  handleKeyDown(event, star);
                }}
                className={cn(
                  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control transition-transform duration-150 ease-mu hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:scale-100',
                )}
              >
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className={cn(
                    starSizeClass,
                    'transition-colors duration-150',
                    isHighlighted
                      ? 'fill-gold text-gold'
                      : 'fill-stroke text-stroke dark:fill-store-card dark:text-store-card',
                  )}
                >
                  <path d={STAR_PATH} />
                </svg>
              </button>
            );
          })}
        </div>

        {shouldShowValue && (
          <span className="font-semibold tabular-nums text-ink dark:text-bodydark1">
            {formatScore(activePreviewStar, locale)}
          </span>
        )}
        {hasReviewCount && (
          <span className="tabular-nums text-muted dark:text-bodydark2">
            ({formatCompactCount(reviewCount, locale)})
          </span>
        )}
      </div>
    );
  }

  return (
    <div role="img" aria-label={label} className={cn(ratingVariants({ size: resolvedSize }), className)} {...rest}>
      <span aria-hidden="true" className="inline-flex items-center gap-0.5">
        {stars.map((star) => {
          const fillRatio = Math.min(1, Math.max(0, clampedValue - (star - 1)));
          const fillPercent = Math.round(fillRatio * 100);
          const isFull = fillPercent === 100;
          const isPartial = fillPercent > 0 && fillPercent < 100;
          const starState = isFull ? 'filled' : isPartial ? 'partial' : 'empty';

          return (
            <span
              key={star}
              data-star-state={starState}
              data-fill-percent={fillPercent}
              className={cn('relative inline-flex shrink-0', starSizeClass)}
            >
              <svg
                viewBox="0 0 20 20"
                className={cn(
                  starSizeClass,
                  isFull ? 'fill-gold text-gold' : 'fill-stroke text-stroke dark:fill-store-card dark:text-store-card',
                )}
              >
                <path d={STAR_PATH} />
              </svg>
              {isPartial && (
                <span
                  className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden"
                  style={{ width: `${fillPercent}%` }}
                >
                  <svg viewBox="0 0 20 20" className={cn(starSizeClass, 'max-w-none shrink-0 fill-gold text-gold')}>
                    <path d={STAR_PATH} />
                  </svg>
                </span>
              )}
            </span>
          );
        })}
      </span>

      {shouldShowValue && (
        <span aria-hidden="true" className="font-semibold tabular-nums text-ink dark:text-bodydark1">
          {formatScore(clampedValue, locale)}
        </span>
      )}
      {hasReviewCount && (
        <span aria-hidden="true" className="tabular-nums text-muted dark:text-bodydark2">
          ({formatCompactCount(reviewCount, locale)})
        </span>
      )}
    </div>
  );
};
