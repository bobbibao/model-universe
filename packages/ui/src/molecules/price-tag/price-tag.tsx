import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { Money } from '../../atoms/money';
import { cn } from '../../lib/cn';
import { formatVnd, normalizeWholeVnd, type UiLocale } from '../../lib/format-vnd';

export const priceTagVariants = cva('inline-flex flex-col tabular-nums', {
  variants: {
    size: {
      card: 'gap-1',
      detail: 'gap-2',
    },
  },
  defaultVariants: {
    size: 'card',
  },
});

export interface IPriceTagLabels {
  readonly saleLabel: string;
  readonly memberLabel: string;
  readonly listLabel: string;
  readonly saveLabel: (savedFormatted: string) => string;
  readonly tooltipText: string;
}

export interface IPriceTagProps
  extends Omit<ComponentPropsWithRef<'span'>, 'children'>, VariantProps<typeof priceTagVariants> {
  readonly priceVnd: number;
  readonly salePriceVnd?: number | undefined;
  readonly memberPriceVnd?: number | undefined;
  readonly discountPercent?: number | undefined;
  readonly locale?: UiLocale | undefined;
  readonly size?: 'card' | 'detail' | undefined;
  readonly shouldShowDiscountBadge?: boolean | undefined;
  readonly labels?: Partial<IPriceTagLabels> | undefined;
}

const isLowerPrice = (offerVnd: number | null, listVnd: number | null): offerVnd is number =>
  offerVnd !== null && listVnd !== null && offerVnd >= 0 && offerVnd < listVnd;

export const PriceTag = ({
  priceVnd,
  salePriceVnd,
  memberPriceVnd,
  discountPercent,
  locale = 'vi',
  size = 'card',
  shouldShowDiscountBadge = true,
  labels,
  className,
  title,
  ...rest
}: IPriceTagProps) => {
  const listPriceVnd = normalizeWholeVnd(priceVnd);
  const saleVnd = salePriceVnd !== undefined ? normalizeWholeVnd(salePriceVnd) : null;
  const memberVnd = memberPriceVnd !== undefined ? normalizeWholeVnd(memberPriceVnd) : null;

  // Sale price takes precedence over member price; UI never invents discount formulas.
  const hasSalePrice = isLowerPrice(saleVnd, listPriceVnd);
  const hasMemberPrice = !hasSalePrice && isLowerPrice(memberVnd, listPriceVnd);
  const isDeal = hasSalePrice || hasMemberPrice;
  // An amount that is not a number stays one here, so Money shows a dash for it.
  const paidVnd = hasSalePrice ? saleVnd : hasMemberPrice ? memberVnd : priceVnd;
  const savedVnd = isDeal && listPriceVnd !== null ? listPriceVnd - paidVnd : 0;

  const computedDiscountPercent =
    discountPercent !== undefined
      ? Math.round(discountPercent)
      : isDeal && listPriceVnd !== null && listPriceVnd > 0
        ? Math.round((savedVnd / listPriceVnd) * 100)
        : 0;
  const hasDiscountBadge = shouldShowDiscountBadge && isDeal && computedDiscountPercent > 0;

  const isDetail = size === 'detail';
  const dealLabel = hasSalePrice ? labels?.saleLabel : hasMemberPrice ? labels?.memberLabel : undefined;
  const hasDealLabel = dealLabel !== undefined && dealLabel.length > 0;
  const listLabel = labels?.listLabel;
  const hasListLabel = listLabel !== undefined && listLabel.length > 0;
  const saveText =
    isDetail && isDeal && savedVnd > 0 && labels?.saveLabel !== undefined
      ? labels.saveLabel(formatVnd(savedVnd, locale))
      : undefined;
  const hasSaveText = saveText !== undefined && saveText.length > 0;
  const resolvedTitle = title ?? labels?.tooltipText;
  const dealKind = hasSalePrice ? 'sale' : hasMemberPrice ? 'member' : 'regular';

  return (
    <span data-deal={dealKind} title={resolvedTitle} className={cn(priceTagVariants({ size }), className)} {...rest}>
      {isDeal && hasDealLabel && (
        <span
          className={cn(
            'font-normal leading-tight text-muted dark:text-bodydark2',
            isDetail ? 'text-sm' : 'text-[13px]',
          )}
        >
          {dealLabel}
        </span>
      )}

      <span className="flex flex-wrap items-center gap-1.5">
        <Money
          amountVnd={paidVnd}
          locale={locale}
          isSplitCurrency
          tone={isDeal ? 'sale' : 'price'}
          size={isDetail ? 'hero' : 'lg'}
          className={cn(isDetail && 'text-[clamp(2rem,3.6vw,2.625rem)] leading-[1.1]')}
        />
        {hasDiscountBadge && (
          <span
            className={cn(
              'inline-flex items-center rounded-full bg-sale font-semibold leading-none text-white',
              isDetail ? 'rounded-[10px] px-2.5 py-1.5 text-base' : 'px-2 py-0.5 text-xs',
            )}
          >
            -{computedDiscountPercent}%
          </span>
        )}
      </span>

      {isDeal && (
        <span className={cn('inline-flex min-w-0 flex-wrap items-baseline', isDetail ? 'gap-2' : 'gap-1.5')}>
          {hasListLabel && (
            <small className={cn('font-normal text-muted dark:text-bodydark2', isDetail ? 'text-sm' : 'text-[13px]')}>
              {listLabel}
            </small>
          )}
          <Money
            amountVnd={priceVnd}
            locale={locale}
            isStrikethrough
            tone="muted"
            size={isDetail ? 'lg' : 'sm'}
            className={cn(isDetail ? 'text-lg decoration-2' : 'text-[13px]')}
          />
          {hasSaveText && (
            <span className={cn('font-medium text-sale dark:text-red-300', isDetail ? 'text-sm' : 'text-[13px]')}>
              {saveText}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
