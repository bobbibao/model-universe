import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { CountUp } from '../../atoms/count-up';
import { Icon, type IconName } from '../../atoms/icon';
import { Money } from '../../atoms/money';
import { Skeleton } from '../../atoms/skeleton';
import { cn } from '../../lib/cn';
import type { UiLocale } from '../../lib/format-vnd';

export const statCardVariants = cva('flex flex-col gap-2 rounded-card border p-4 transition-colors', {
  variants: {
    tone: {
      default: 'border-transparent bg-surface text-ink',
      lead: 'border-transparent bg-night text-night-ink',
      navy: 'border-transparent bg-night-raised text-night-ink',
      brand:
        'border-brand/25 bg-brand-soft/60 text-ink shadow-mu-sm dark:border-brand-glow/30 dark:bg-brand/15 dark:text-bodydark1',
      warning:
        'border-amber-300/80 bg-amber-50/75 text-ink shadow-mu-sm dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-bodydark1',
      danger:
        'border-rose-300/80 bg-rose-50/75 text-ink shadow-mu-sm dark:border-rose-700/60 dark:bg-rose-950/35 dark:text-bodydark1',
    },
  },
  defaultVariants: {
    tone: 'default',
  },
});

type StatCardTone = NonNullable<VariantProps<typeof statCardVariants>['tone']>;

const VALUE_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-ink dark:text-white',
  lead: 'text-night-ink',
  navy: 'text-night-ink',
  brand: 'text-brand-deep dark:text-brand-glow',
  warning: 'text-amber-900 dark:text-amber-200',
  danger: 'text-rose-900 dark:text-rose-200',
};

const ICON_CONTAINER_CLASSES: Record<StatCardTone, string> = {
  default: 'bg-fill text-ink-muted dark:bg-meta-4 dark:text-bodydark1',
  lead: 'bg-night-raised text-night-ink',
  navy: 'bg-night-line text-night-ink',
  brand: 'bg-brand/15 text-brand-deep dark:bg-brand/25 dark:text-brand-glow',
  warning: 'bg-amber-200/70 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  danger: 'bg-rose-200/70 text-rose-900 dark:bg-rose-900/60 dark:text-rose-200',
};

// Percentage change against the prior period; null when there is nothing valid to compare against.
export const computePercentChange = (
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null => {
  if (
    current === null ||
    current === undefined ||
    previous === null ||
    previous === undefined ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
};

export interface IStatCardProps
  extends Omit<ComponentPropsWithRef<'article'>, 'children'>, VariantProps<typeof statCardVariants> {
  readonly label: ReactNode;
  readonly value?: ReactNode | undefined;
  readonly amountVnd?: number | undefined;
  readonly locale?: UiLocale | undefined;
  readonly isCompactMoney?: boolean | undefined;
  readonly changePercent?: number | null | undefined;
  readonly isLowerBetter?: boolean | undefined;
  readonly comparisonLabel?: ReactNode | undefined;
  readonly emptyComparisonLabel?: ReactNode | undefined;
  readonly detail?: ReactNode | undefined;
  readonly iconName?: IconName | undefined;
  readonly tone?: StatCardTone | undefined;
  readonly isLoading?: boolean | undefined;
  readonly action?: ReactNode | undefined;
}

export const StatCard = ({
  label,
  value,
  amountVnd,
  locale = 'vi',
  isCompactMoney = false,
  changePercent,
  isLowerBetter = false,
  comparisonLabel,
  emptyComparisonLabel,
  detail,
  iconName,
  tone = 'default',
  isLoading = false,
  action,
  className,
  ...rest
}: IStatCardProps) => {
  const resolvedTone: StatCardTone = tone;
  const isDarkSurface = resolvedTone === 'lead' || resolvedTone === 'navy';
  const hasChangePercent = changePercent !== undefined && changePercent !== null && Number.isFinite(changePercent);
  const hasComparisonLabel = comparisonLabel !== undefined;
  const hasEmptyComparisonLabel = emptyComparisonLabel !== undefined;
  const hasDetail = detail !== undefined;
  const hasAction = action !== undefined;

  const isUp = hasChangePercent && changePercent >= 0;
  const isFavorable = hasChangePercent && (isLowerBetter ? changePercent <= 0 : changePercent >= 0);
  const formattedDelta = hasChangePercent
    ? Math.abs(changePercent).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN', {
        maximumFractionDigits: 1,
      })
    : null;

  const mutedTextClass = isDarkSurface ? 'text-navy-300' : 'text-muted dark:text-bodydark2';
  const deltaToneClass = isDarkSurface
    ? isFavorable
      ? 'text-brand-glow'
      : 'text-red-300'
    : isFavorable
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-danger dark:text-rose-400';

  return (
    <article
      aria-busy={isLoading || undefined}
      data-tone={resolvedTone}
      className={cn(statCardVariants({ tone: resolvedTone }), className)}
      {...rest}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {iconName !== undefined && (
            <span
              className={cn(
                'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control',
                ICON_CONTAINER_CLASSES[resolvedTone],
              )}
            >
              <Icon name={iconName} size={16} />
            </span>
          )}
          <span className={cn('truncate text-xs font-medium', mutedTextClass)}>{label}</span>
        </div>
        {hasAction && <div className="shrink-0">{action}</div>}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2 pt-0.5">
          <Skeleton shape="rect" className={cn('h-7 w-2/3', isDarkSurface && 'opacity-30')} />
          <Skeleton shape="text" className={cn('h-3.5 w-1/2', isDarkSurface && 'opacity-30')} />
        </div>
      ) : (
        <>
          <div
            className={cn(
              'min-w-0 truncate text-lg font-semibold sm:text-2xl tracking-[-0.02em] tabular-nums',
              VALUE_TONE_CLASSES[resolvedTone],
            )}
          >
            {amountVnd !== undefined ? (
              <CountUp value={amountVnd}>
                {(shown) => (
                  <Money
                    amountVnd={shown}
                    locale={locale}
                    isCompact={isCompactMoney}
                    size="xl"
                    className={cn('font-semibold tracking-[-0.02em] max-sm:text-lg', VALUE_TONE_CLASSES[resolvedTone])}
                  />
                )}
              </CountUp>
            ) : (
              value
            )}
          </div>

          {hasDetail && <p className={cn('text-xs font-medium', mutedTextClass)}>{detail}</p>}

          {hasChangePercent && formattedDelta !== null ? (
            <p
              data-delta={isFavorable ? 'positive' : 'negative'}
              className={cn('flex flex-wrap items-baseline gap-1 text-xs font-medium tabular-nums', deltaToneClass)}
            >
              <span aria-hidden="true" className="text-[0.625rem]">
                {isUp ? '▲' : '▼'}
              </span>
              <span className="sr-only">{isUp ? '+' : '-'}</span>
              <span>{formattedDelta}%</span>
              {hasComparisonLabel && (
                <span className={cn('ml-0.5 font-normal', mutedTextClass)}>{comparisonLabel}</span>
              )}
            </p>
          ) : hasEmptyComparisonLabel ? (
            <p className={cn('text-xs font-normal', mutedTextClass)}>{emptyComparisonLabel}</p>
          ) : changePercent === undefined && hasComparisonLabel ? (
            <p className={cn('text-xs font-normal', mutedTextClass)}>{comparisonLabel}</p>
          ) : null}
        </>
      )}
    </article>
  );
};
