'use client';

import type { ComponentPropsWithRef, JSX, ReactNode } from 'react';
import { Badge, type IBadgeProps } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { Image } from '../../atoms/image';
import { Money } from '../../atoms/money';
import { cn } from '../../lib/cn';
import { normalizeWholeVnd, type UiLocale } from '../../lib/format-vnd';
import { QuantityStepper } from '../../molecules/quantity-stepper';

export interface ICartLineItemData {
  readonly id: string;
  readonly name: string;
  readonly href?: string | undefined;
  readonly imageUrl?: string | null | undefined;
  readonly brandName?: string | undefined;
  readonly conditionBadge?: string | undefined;
  readonly conditionTone?: NonNullable<IBadgeProps['tone']> | undefined;
  readonly partnerNote?: string | undefined;
  readonly unitPriceVnd: number;
  readonly listPriceVnd?: number | undefined;
  readonly memberPriceVnd?: number | undefined;
  readonly discountPercent?: number | undefined;
  readonly lineTotalVnd: number;
  readonly quantity: number;
  readonly minQuantity?: number | undefined;
  readonly maxQuantity?: number | undefined;
  readonly statusMessage?: string | undefined;
  readonly statusTone?: 'warning' | 'danger' | undefined;
  readonly isUnavailable?: boolean | undefined;
  readonly isExcluded?: boolean | undefined;
}

export interface ICartLineLinkProps {
  readonly href: string;
  readonly className: string;
  readonly 'aria-label'?: string | undefined;
  readonly children: ReactNode;
}

export interface ICartLineLabels {
  readonly brandPrefix: string;
  readonly listPriceAriaLabel: string;
  readonly memberPricePrefix: string;
  readonly decreaseQuantity: (name: string) => string;
  readonly increaseQuantity: (name: string) => string;
  readonly quantityOf: (name: string) => string;
  readonly remove: string;
  readonly removeItemAriaLabel: (name: string) => string;
}

const getDefaultLabels = (locale: UiLocale): ICartLineLabels =>
  locale === 'en'
    ? {
        brandPrefix: 'Brand',
        listPriceAriaLabel: 'List price',
        memberPricePrefix: 'Member price',
        decreaseQuantity: (name) => `Decrease quantity of ${name}`,
        increaseQuantity: (name) => `Increase quantity of ${name}`,
        quantityOf: (name) => `Quantity of ${name}`,
        remove: 'Remove',
        removeItemAriaLabel: (name) => `Remove ${name}`,
      }
    : {
        brandPrefix: 'Hãng',
        listPriceAriaLabel: 'Giá gốc',
        memberPricePrefix: 'Giá thành viên',
        decreaseQuantity: (name) => `Giảm số lượng ${name}`,
        increaseQuantity: (name) => `Tăng số lượng ${name}`,
        quantityOf: (name) => `Số lượng ${name}`,
        remove: 'Xóa',
        removeItemAriaLabel: (name) => `Xóa ${name}`,
      };

export interface ICartLineProps extends Omit<ComponentPropsWithRef<'article'>, 'children'> {
  readonly item: ICartLineItemData;
  readonly locale?: UiLocale | undefined;
  readonly onQuantityChange: (nextQuantity: number) => void;
  readonly onRemove: () => void;
  readonly reduceToStockLabel?: string | undefined;
  readonly onReduceToAvailableStock?: (() => void) | undefined;
  readonly renderLink?: ((props: ICartLineLinkProps) => ReactNode) | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly labels?: Partial<ICartLineLabels> | undefined;
}

export const CartLine = ({
  item,
  locale = 'vi',
  onQuantityChange,
  onRemove,
  reduceToStockLabel,
  onReduceToAvailableStock,
  renderLink,
  isDisabled = false,
  labels,
  className,
  ...rest
}: ICartLineProps): JSX.Element => {
  const defaults = getDefaultLabels(locale);
  const resolvedLabels: ICartLineLabels = {
    brandPrefix: labels?.brandPrefix ?? defaults.brandPrefix,
    listPriceAriaLabel: labels?.listPriceAriaLabel ?? defaults.listPriceAriaLabel,
    memberPricePrefix: labels?.memberPricePrefix ?? defaults.memberPricePrefix,
    decreaseQuantity: labels?.decreaseQuantity ?? defaults.decreaseQuantity,
    increaseQuantity: labels?.increaseQuantity ?? defaults.increaseQuantity,
    quantityOf: labels?.quantityOf ?? defaults.quantityOf,
    remove: labels?.remove ?? defaults.remove,
    removeItemAriaLabel: labels?.removeItemAriaLabel ?? defaults.removeItemAriaLabel,
  };

  const isItemUnavailable = Boolean(item.isUnavailable);
  const isLineExcluded = Boolean(item.isExcluded);
  const isStepperDisabled = isDisabled || isItemUnavailable;
  const hasHref = typeof item.href === 'string' && item.href.trim().length > 0;
  const hasBrand = typeof item.brandName === 'string' && item.brandName.trim().length > 0;
  const hasConditionBadge = typeof item.conditionBadge === 'string' && item.conditionBadge.trim().length > 0;
  const hasPartnerNote = typeof item.partnerNote === 'string' && item.partnerNote.trim().length > 0;
  const hasStatusMessage = typeof item.statusMessage === 'string' && item.statusMessage.trim().length > 0;
  const hasReduceAction =
    typeof reduceToStockLabel === 'string' &&
    reduceToStockLabel.trim().length > 0 &&
    onReduceToAvailableStock !== undefined;

  const normalizedUnitVnd = normalizeWholeVnd(item.unitPriceVnd);
  const normalizedListVnd = item.listPriceVnd !== undefined ? normalizeWholeVnd(item.listPriceVnd) : undefined;
  const normalizedMemberVnd = item.memberPriceVnd !== undefined ? normalizeWholeVnd(item.memberPriceVnd) : undefined;

  const hasListDiscount = normalizedListVnd !== undefined && normalizedListVnd > normalizedUnitVnd;
  const hasDiscountPercent =
    hasListDiscount && item.discountPercent !== undefined && Math.round(item.discountPercent) > 0;
  const hasMemberPriceHint = normalizedMemberVnd !== undefined && normalizedMemberVnd < normalizedUnitVnd;

  const renderItemLink = (linkClassName: string, children: ReactNode, ariaLabel?: string): ReactNode => {
    if (!hasHref) {
      return <div className={linkClassName}>{children}</div>;
    }
    if (renderLink !== undefined) {
      return renderLink({
        href: item.href,
        className: linkClassName,
        'aria-label': ariaLabel,
        children,
      });
    }
    return (
      <a href={item.href} className={linkClassName} aria-label={ariaLabel}>
        {children}
      </a>
    );
  };

  return (
    <article
      data-unavailable={isItemUnavailable ? 'true' : undefined}
      data-excluded={isLineExcluded ? 'true' : undefined}
      className={cn(
        'grid grid-cols-[88px_minmax(0,1fr)] items-start gap-4 border-b border-ivory-line py-5 last:border-b-0 sm:grid-cols-[88px_minmax(0,1fr)_auto] dark:border-strokedark',
        className,
      )}
      {...rest}
    >
      {renderItemLink(
        cn(
          'relative block h-[88px] w-[88px] overflow-hidden rounded-[10px] border border-ivory-line bg-[#eaf0f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-strokedark dark:bg-store-card',
          isItemUnavailable && 'opacity-50',
        ),
        <Image src={item.imageUrl} alt={item.name} fit="contain" isFill sizes="88px" className="p-1.5" />,
        item.name,
      )}

      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-sm leading-snug font-semibold text-ink dark:text-white">
          {renderItemLink(
            'transition-colors hover:text-brand-deep hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:text-brand-glow',
            item.name,
          )}
        </h3>

        {(hasBrand || hasConditionBadge) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {hasBrand && (
              <Badge tone="neutral" appearance="soft" size="sm">
                {resolvedLabels.brandPrefix}: {item.brandName}
              </Badge>
            )}
            {hasConditionBadge && (
              <Badge tone={item.conditionTone ?? 'warning'} appearance="soft" size="sm">
                {item.conditionBadge}
              </Badge>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-baseline gap-2">
          <Money amountVnd={normalizedUnitVnd} locale={locale} tone="price" size="md" />
          {hasListDiscount && (
            <>
              <Money
                amountVnd={normalizedListVnd}
                locale={locale}
                isStrikethrough
                tone="muted"
                size="xs"
                aria-label={resolvedLabels.listPriceAriaLabel}
              />
              {hasDiscountPercent && (
                <Badge tone="sale" appearance="soft" size="sm">
                  -{Math.round(item.discountPercent)}%
                </Badge>
              )}
            </>
          )}
          {hasMemberPriceHint && (
            <span className="inline-flex items-baseline gap-1 text-xs text-muted dark:text-bodydark2">
              <span>{resolvedLabels.memberPricePrefix}</span>
              <Money amountVnd={normalizedMemberVnd} locale={locale} tone="brand" size="xs" />
            </span>
          )}
        </div>

        {hasPartnerNote && (
          <p className="text-xs font-medium text-brand-deep dark:text-brand-glow">{item.partnerNote}</p>
        )}

        {hasStatusMessage && (
          <p
            role="status"
            className={cn(
              'inline-flex items-center gap-1.5 text-xs font-medium',
              item.statusTone === 'warning' ? 'text-amber-700 dark:text-amber-300' : 'text-danger',
            )}
          >
            <Icon name="alert" size={14} />
            <span>{item.statusMessage}</span>
          </p>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <QuantityStepper
            value={item.quantity}
            min={item.minQuantity ?? 1}
            max={item.maxQuantity}
            isDisabled={isStepperDisabled}
            decreaseLabel={resolvedLabels.decreaseQuantity(item.name)}
            increaseLabel={resolvedLabels.increaseQuantity(item.name)}
            quantityLabel={resolvedLabels.quantityOf(item.name)}
            onValueChange={onQuantityChange}
          />

          {hasReduceAction && (
            <Button
              variant="link"
              size="sm"
              disabled={isDisabled}
              onClick={onReduceToAvailableStock}
              className="px-2 text-xs font-semibold text-brand-deep dark:text-brand-glow"
            >
              {reduceToStockLabel}
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            disabled={isDisabled}
            leadingIcon={<Icon name="close" size={14} />}
            aria-label={resolvedLabels.removeItemAriaLabel(item.name)}
            onClick={onRemove}
            className="px-2.5 text-xs text-muted hover:text-danger dark:text-bodydark2 dark:hover:text-danger"
          >
            {resolvedLabels.remove}
          </Button>
        </div>
      </div>

      <div className="col-start-2 sm:col-start-3 sm:text-right">
        <Money
          amountVnd={item.lineTotalVnd}
          locale={locale}
          tone={isLineExcluded ? 'muted' : 'default'}
          size="md"
          isStrikethrough={isLineExcluded}
          className="font-semibold"
        />
      </div>
    </article>
  );
};
