import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { Icon, type IconName } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export type TimelineItemStatus = 'completed' | 'current' | 'upcoming' | 'warning' | 'danger';
export type TimelineOrientation = 'vertical' | 'horizontal';

export const timelineDotVariants = cva(
  'relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border-2 font-semibold transition-colors duration-150 ease-mu',
  {
    variants: {
      status: {
        completed: 'border-brand bg-brand text-brand-ink shadow-mu-sm',
        current:
          'border-navy-950 bg-navy-950 text-white ring-4 ring-navy-950/15 shadow-mu-sm dark:border-brand dark:bg-brand dark:text-brand-ink dark:ring-brand/25',
        upcoming:
          'border-line-strong bg-surface text-muted dark:border-form-strokedark dark:bg-boxdark dark:text-bodydark',
        warning:
          'border-warning bg-gold-soft text-gold-deep ring-4 ring-warning/15 dark:border-warning dark:bg-warning/20 dark:text-warning',
        danger:
          'border-danger bg-sale-soft text-danger ring-4 ring-danger/15 dark:border-danger dark:bg-danger/20 dark:text-rose-300',
      },
      size: {
        sm: 'h-7 w-7 text-[11px]',
        md: 'h-8 w-8 text-xs',
      },
    },
    defaultVariants: {
      status: 'upcoming',
      size: 'md',
    },
  },
);

export interface ITimelineItem {
  readonly id: string;
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly timestamp?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
  readonly status?: TimelineItemStatus | undefined;
  readonly iconName?: IconName | undefined;
}

export interface ITimelineProps
  extends Omit<ComponentPropsWithRef<'ol'>, 'children'>, Pick<VariantProps<typeof timelineDotVariants>, 'size'> {
  readonly items: readonly ITimelineItem[];
  readonly orientation?: TimelineOrientation | undefined;
  readonly shouldShowStepNumbers?: boolean | undefined;
}

const renderDotContent = (
  item: ITimelineItem,
  index: number,
  status: TimelineItemStatus,
  shouldShowNumber: boolean,
): JSX.Element => {
  if (item.iconName !== undefined) {
    return <Icon name={item.iconName} size={14} />;
  }
  if (status === 'completed') {
    return <Icon name="check" size={14} strokeWidth={2.25} />;
  }
  if (status === 'warning' || status === 'danger') {
    return <Icon name="alert" size={14} />;
  }
  if (shouldShowNumber) {
    return <span className="tabular-nums">{index + 1}</span>;
  }
  return <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />;
};

export const Timeline = ({
  items,
  orientation = 'vertical',
  size = 'md',
  shouldShowStepNumbers,
  className,
  ...restProps
}: ITimelineProps): JSX.Element => {
  const isHorizontal = orientation === 'horizontal';
  const shouldDisplayStepNumbers = shouldShowStepNumbers ?? isHorizontal;
  const resolvedSize = size ?? 'md';

  if (isHorizontal) {
    return (
      <ol
        data-slot="timeline"
        data-orientation="horizontal"
        className={cn('flex w-full items-start', className)}
        {...restProps}
      >
        {items.map((item, index) => {
          const status: TimelineItemStatus = item.status ?? 'upcoming';
          const isCurrent = status === 'current';
          const isCompleted = status === 'completed';
          const isLast = index === items.length - 1;
          const hasDescription =
            item.description !== undefined && item.description !== null && item.description !== false;
          const hasTimestamp = item.timestamp !== undefined && item.timestamp !== null && item.timestamp !== false;
          const hasMeta = item.meta !== undefined && item.meta !== null && item.meta !== false;

          return (
            <li
              key={item.id}
              aria-current={isCurrent ? 'step' : undefined}
              data-slot="timeline-item"
              data-status={status}
              className="relative flex min-w-0 flex-1 flex-col items-center px-1.5 text-center"
            >
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute top-4 left-[calc(50%+1rem)] right-[calc(-50%+1rem)] h-0.5',
                    resolvedSize === 'sm' ? 'top-3.5 left-[calc(50%+0.875rem)] right-[calc(-50%+0.875rem)]' : '',
                    isCompleted ? 'bg-brand' : 'bg-ivory-line dark:bg-strokedark',
                  )}
                />
              ) : null}

              <span className={timelineDotVariants({ status, size: resolvedSize })}>
                {renderDotContent(item, index, status, shouldDisplayStepNumbers)}
              </span>

              <span
                className={cn(
                  'mt-2 text-xs leading-snug font-semibold break-words sm:text-sm',
                  isCurrent
                    ? 'text-ink dark:text-white'
                    : isCompleted
                      ? 'text-ink-muted dark:text-bodydark1'
                      : 'text-muted dark:text-bodydark',
                )}
              >
                {item.title}
              </span>

              {hasDescription ? (
                <p className="mt-0.5 line-clamp-2 text-xs text-muted dark:text-bodydark">{item.description}</p>
              ) : null}

              {hasTimestamp ? (
                <span className="mt-1 text-[11px] text-muted tabular-nums dark:text-bodydark2">{item.timestamp}</span>
              ) : null}

              {hasMeta ? <div className="mt-1.5">{item.meta}</div> : null}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol data-slot="timeline" data-orientation="vertical" className={cn('space-y-4', className)} {...restProps}>
      {items.map((item, index) => {
        const status: TimelineItemStatus = item.status ?? 'upcoming';
        const isCurrent = status === 'current';
        const isCompleted = status === 'completed';
        const isLast = index === items.length - 1;
        const hasDescription =
          item.description !== undefined && item.description !== null && item.description !== false;
        const hasTimestamp = item.timestamp !== undefined && item.timestamp !== null && item.timestamp !== false;
        const hasMeta = item.meta !== undefined && item.meta !== null && item.meta !== false;

        return (
          <li
            key={item.id}
            aria-current={isCurrent ? 'step' : undefined}
            data-slot="timeline-item"
            data-status={status}
            className="relative flex items-start gap-3.5"
          >
            <div className="relative flex flex-col items-center self-stretch">
              <span className={timelineDotVariants({ status, size: resolvedSize })}>
                {renderDotContent(item, index, status, shouldDisplayStepNumbers)}
              </span>
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-1.5 w-0.5 flex-1 rounded-full',
                    isCompleted ? 'bg-brand' : 'bg-ivory-line dark:bg-strokedark',
                  )}
                />
              ) : null}
            </div>

            <div className="min-w-0 flex-1 rounded-card border border-ivory-line bg-surface px-4 py-3 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    status === 'upcoming' ? 'text-ink-muted dark:text-bodydark1' : 'text-ink dark:text-white',
                  )}
                >
                  {item.title}
                </span>
                {hasTimestamp ? (
                  <span className="text-xs text-muted tabular-nums dark:text-bodydark2">{item.timestamp}</span>
                ) : null}
              </div>

              {hasDescription ? (
                <p className="mt-1 text-sm leading-relaxed text-ink-muted whitespace-pre-line dark:text-bodydark">
                  {item.description}
                </p>
              ) : null}

              {hasMeta ? <div className="mt-2 flex flex-wrap items-center gap-2">{item.meta}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
