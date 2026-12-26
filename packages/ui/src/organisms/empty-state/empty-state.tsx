import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { Icon, type IconName } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export const emptyStateVariants = cva('flex flex-col items-center justify-center text-center', {
  variants: {
    size: {
      sm: 'gap-2.5 px-5 py-8',
      md: 'gap-3.5 px-6 py-12',
      lg: 'gap-4 px-8 py-16',
    },
    tone: {
      surface: 'rounded-panel border border-ivory-line bg-surface shadow-mu-sm dark:border-strokedark dark:bg-boxdark',
      paper: 'rounded-panel border border-ivory-line bg-ivory-card dark:border-strokedark dark:bg-boxdark-2',
      plain: 'bg-transparent',
    },
  },
  defaultVariants: {
    size: 'md',
    tone: 'surface',
  },
});

const ICON_CONTAINER_SIZE_CLASSES = {
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-20 w-20',
} as const;

const ICON_PIXEL_SIZES = {
  sm: 24,
  md: 32,
  lg: 40,
} as const;

const TITLE_SIZE_CLASSES = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-title-sm',
} as const;

export interface IEmptyStateProps
  extends Omit<ComponentPropsWithRef<'div'>, 'title'>, VariantProps<typeof emptyStateVariants> {
  readonly title: ReactNode;
  /** `h1` when it stands in place of a whole page. */
  readonly titleAs?: 'h1' | 'h2' | undefined;
  readonly description?: ReactNode | undefined;
  readonly iconName?: IconName | undefined;
  readonly illustration?: ReactNode | undefined;
  readonly action?: ReactNode | undefined;
  readonly secondaryAction?: ReactNode | undefined;
}

export const EmptyState = ({
  title,
  titleAs: Title = 'h2',
  description,
  iconName,
  illustration,
  action,
  secondaryAction,
  size = 'md',
  tone = 'surface',
  className,
  ...restProps
}: IEmptyStateProps): JSX.Element => {
  const resolvedSize = size ?? 'md';
  const hasIllustration = illustration !== undefined && illustration !== null && illustration !== false;
  const hasIcon = !hasIllustration && iconName !== undefined;
  const hasDescription = description !== undefined && description !== null && description !== false;
  const hasActions =
    (action !== undefined && action !== null && action !== false) ||
    (secondaryAction !== undefined && secondaryAction !== null && secondaryAction !== false);

  return (
    <div
      data-slot="empty-state"
      className={cn(emptyStateVariants({ size: resolvedSize, tone }), className)}
      {...restProps}
    >
      {hasIllustration ? (
        <div data-slot="empty-state-illustration" className="mb-1 flex items-center justify-center">
          {illustration}
        </div>
      ) : null}

      {hasIcon ? (
        <span
          aria-hidden="true"
          data-slot="empty-state-icon"
          className={cn(
            'mb-1 inline-flex items-center justify-center rounded-full border border-ivory-line bg-fill/75 text-navy-900 dark:border-strokedark dark:bg-meta-4 dark:text-bodydark1',
            ICON_CONTAINER_SIZE_CLASSES[resolvedSize],
          )}
        >
          <Icon name={iconName} size={ICON_PIXEL_SIZES[resolvedSize]} />
        </span>
      ) : null}

      <Title
        className={cn(
          'max-w-md font-semibold tracking-tight text-ink dark:text-white',
          TITLE_SIZE_CLASSES[resolvedSize],
        )}
      >
        {title}
      </Title>

      {hasDescription ? (
        <p className="max-w-md text-sm leading-relaxed text-ink-muted dark:text-bodydark">{description}</p>
      ) : null}

      {hasActions ? (
        <div data-slot="empty-state-actions" className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
};
