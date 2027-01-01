import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const badgeVariants = cva(
  'inline-flex items-center rounded-full border font-semibold whitespace-nowrap transition-colors',
  {
    variants: {
      tone: {
        neutral: '',
        brand: '',
        navy: '',
        gold: '',
        success: '',
        warning: '',
        danger: '',
        info: '',
        sale: '',
      },
      appearance: {
        soft: '',
        solid: 'border-transparent',
        outline: 'bg-transparent',
      },
      size: {
        sm: 'gap-1.5 px-2.5 py-0.5 text-[0.6875rem] leading-4',
        md: 'gap-2 px-3 py-1 text-xs leading-4',
      },
    },
    compoundVariants: [
      {
        tone: 'neutral',
        appearance: 'soft',
        className: 'border-line bg-fill text-ink dark:border-strokedark dark:bg-meta-4 dark:text-bodydark1',
      },
      {
        tone: 'neutral',
        appearance: 'solid',
        className: 'bg-ink text-white dark:bg-bodydark1 dark:text-boxdark-2',
      },
      {
        tone: 'neutral',
        appearance: 'outline',
        className: 'border-line-strong text-ink-muted dark:border-form-strokedark dark:text-bodydark1',
      },
      {
        tone: 'brand',
        appearance: 'soft',
        className:
          'border-brand/20 bg-brand-soft text-brand-deep dark:border-brand-glow/30 dark:bg-brand/20 dark:text-brand-glow',
      },
      {
        tone: 'brand',
        appearance: 'solid',
        className: 'bg-brand text-brand-ink',
      },
      {
        tone: 'brand',
        appearance: 'outline',
        className: 'border-brand text-brand-deep dark:border-brand-glow dark:text-brand-glow',
      },
      {
        tone: 'navy',
        appearance: 'soft',
        className:
          'border-navy-800/15 bg-navy-950/10 text-navy-900 dark:border-navy-300/25 dark:bg-navy-800/60 dark:text-bodydark1',
      },
      {
        tone: 'navy',
        appearance: 'solid',
        className: 'bg-navy-950 text-white dark:bg-navy-800',
      },
      {
        tone: 'navy',
        appearance: 'outline',
        className: 'border-navy-800/40 text-navy-900 dark:border-navy-300/50 dark:text-navy-300',
      },
      {
        tone: 'gold',
        appearance: 'soft',
        className:
          'border-gold/40 bg-gold-soft text-gold-deep dark:border-gold/35 dark:bg-gold/15 dark:text-gold-light',
      },
      {
        tone: 'gold',
        appearance: 'solid',
        className: 'bg-gold text-navy-950',
      },
      {
        tone: 'gold',
        appearance: 'outline',
        className: 'border-gold-deep/45 text-gold-deep dark:border-gold/60 dark:text-gold-light',
      },
      {
        tone: 'success',
        appearance: 'soft',
        className:
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300',
      },
      {
        tone: 'success',
        appearance: 'solid',
        className: 'bg-success text-white',
      },
      {
        tone: 'success',
        appearance: 'outline',
        className: 'border-success/50 text-emerald-800 dark:text-emerald-300',
      },
      {
        tone: 'warning',
        appearance: 'soft',
        className:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300',
      },
      {
        tone: 'warning',
        appearance: 'solid',
        className: 'bg-warning text-navy-950',
      },
      {
        tone: 'warning',
        appearance: 'outline',
        className: 'border-amber-500/60 text-amber-800 dark:border-amber-400/50 dark:text-amber-300',
      },
      {
        tone: 'danger',
        appearance: 'soft',
        className:
          'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300',
      },
      {
        tone: 'danger',
        appearance: 'solid',
        className: 'bg-danger text-white',
      },
      {
        tone: 'danger',
        appearance: 'outline',
        className: 'border-danger/50 text-rose-800 dark:text-rose-300',
      },
      {
        tone: 'info',
        appearance: 'soft',
        className: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300',
      },
      {
        tone: 'info',
        appearance: 'solid',
        className: 'bg-meta-5 text-white',
      },
      {
        tone: 'info',
        appearance: 'outline',
        className: 'border-meta-5/50 text-sky-800 dark:text-sky-300',
      },
      {
        tone: 'sale',
        appearance: 'soft',
        className: 'border-sale/20 bg-sale-soft text-sale-deep dark:border-sale/40 dark:bg-sale/20 dark:text-red-200',
      },
      {
        tone: 'sale',
        appearance: 'solid',
        className: 'bg-sale text-white',
      },
      {
        tone: 'sale',
        appearance: 'outline',
        className: 'border-sale/50 text-sale-deep dark:border-sale/60 dark:text-red-300',
      },
    ],
    defaultVariants: {
      tone: 'neutral',
      appearance: 'soft',
      size: 'sm',
    },
  },
);

type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

const BADGE_DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-muted dark:bg-bodydark2',
  brand: 'bg-brand dark:bg-brand-glow',
  navy: 'bg-navy-800 dark:bg-navy-300',
  gold: 'bg-gold-deep dark:bg-gold',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  info: 'bg-sky-500',
  sale: 'bg-sale',
};

export interface IBadgeProps extends ComponentPropsWithRef<'span'>, VariantProps<typeof badgeVariants> {
  readonly hasDot?: boolean | undefined;
  readonly leadingIcon?: ReactNode | undefined;
}

export const Badge = ({
  tone = 'neutral',
  appearance = 'soft',
  size = 'sm',
  hasDot = false,
  leadingIcon,
  className,
  children,
  ...rest
}: IBadgeProps) => {
  const resolvedTone: BadgeTone = tone ?? 'neutral';
  const isSolid = appearance === 'solid';
  const hasLeadingIcon = leadingIcon !== undefined && leadingIcon !== null && leadingIcon !== false;

  return (
    <span className={cn(badgeVariants({ tone: resolvedTone, appearance, size }), className)} {...rest}>
      {hasDot && (
        <span
          aria-hidden="true"
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            isSolid ? 'bg-current opacity-85' : BADGE_DOT_CLASSES[resolvedTone],
          )}
        />
      )}
      {hasLeadingIcon && (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center">
          {leadingIcon}
        </span>
      )}
      {children}
    </span>
  );
};
