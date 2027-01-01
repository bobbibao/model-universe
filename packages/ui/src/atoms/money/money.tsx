import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { cn } from '../../lib/cn';
import { formatCompactVnd, formatVnd, splitVnd, type UiLocale } from '../../lib/format-vnd';

export const moneyVariants = cva('inline-flex items-baseline whitespace-nowrap tabular-nums', {
  variants: {
    tone: {
      default: 'text-ink dark:text-bodydark1',
      price: 'font-semibold tracking-[-0.02em] text-sale',
      sale: 'font-semibold tracking-[-0.02em] text-sale-deep dark:text-red-400',
      brand: 'font-semibold text-brand-deep dark:text-brand-glow',
      muted: 'font-normal text-muted dark:text-bodydark2',
      success: 'font-semibold text-emerald-700 dark:text-emerald-400',
      danger: 'font-semibold text-danger',
    },
    size: {
      xs: 'text-xs leading-4',
      sm: 'text-[0.8125rem] leading-4',
      md: 'text-sm leading-5',
      lg: 'text-[1.1875rem] leading-[1.15]',
      xl: 'text-2xl leading-tight',
      hero: 'text-[1.875rem] leading-[1.1] tracking-[-0.025em]',
    },
  },
  defaultVariants: {
    tone: 'default',
    size: 'md',
  },
});

export interface IMoneyProps
  extends Omit<ComponentPropsWithRef<'span'>, 'children'>, VariantProps<typeof moneyVariants> {
  readonly amountVnd: number;
  readonly locale?: UiLocale | undefined;
  readonly isCompact?: boolean | undefined;
  readonly isSplitCurrency?: boolean | undefined;
  readonly isStrikethrough?: boolean | undefined;
  readonly showSign?: boolean | undefined;
}

export const Money = ({
  amountVnd,
  locale = 'vi',
  isCompact = false,
  isSplitCurrency = false,
  isStrikethrough = false,
  showSign: shouldShowSign = false,
  tone = 'default',
  size = 'md',
  className,
  ...rest
}: IMoneyProps) => {
  const formattedBase = isCompact ? formatCompactVnd(amountVnd, locale) : formatVnd(amountVnd, locale);
  const isPositive = Number.isFinite(amountVnd) && Math.round(amountVnd) > 0;
  const formatted = shouldShowSign && isPositive ? `+${formattedBase}` : formattedBase;
  const splitParts = isSplitCurrency ? splitVnd(formatted) : null;
  const hasSplitCurrency = splitParts !== null && splitParts.currency.length > 0;

  const content =
    splitParts !== null && hasSplitCurrency ? (
      <>
        <span>{splitParts.amount}</span>
        <small className="relative -top-[0.28em] ml-[1px] text-[0.65em] font-semibold">{splitParts.currency}</small>
      </>
    ) : (
      formatted
    );

  const classes = cn(moneyVariants({ tone, size }), isStrikethrough && 'line-through', className);

  if (isStrikethrough) {
    return (
      <s className={classes} {...rest}>
        {content}
      </s>
    );
  }

  return (
    <span className={classes} {...rest}>
      {content}
    </span>
  );
};
