'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type JSX,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Badge, type IBadgeProps } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Image } from '../../atoms/image';
import { useCountdown } from '../../hooks/use-countdown';
import { cn } from '../../lib/cn';
import { formatCompactCount, formatVnd, normalizeWholeVnd, type UiLocale } from '../../lib/format-vnd';
import { PriceTag, type IPriceTagLabels } from '../../molecules/price-tag';
import { Rating } from '../../molecules/rating';
import { StatusBadge } from '../../molecules/status-badge';

const THREE_DAYS_MS = 3 * 86_400_000;
const ADDED_FEEDBACK_MS = 1400;
const SCARCE_STOCK_LIMIT = 3;
const DEFAULT_IMAGE_SIZES = '(min-width: 1440px) 320px, (min-width: 1024px) 28vw, (min-width: 640px) 33vw, 50vw';

export const productCardVariants = cva(
  'group relative flex flex-col overflow-hidden rounded-[16px] border border-ivory-line bg-surface transition duration-200 ease-mu hover:border-line-strong hover:shadow-mu-md focus-within:border-line-strong dark:border-strokedark dark:bg-boxdark',
  {
    variants: {
      variant: {
        grid: '',
        rail: 'h-full hover:shadow-none',
      },
      isSoldOut: {
        true: 'opacity-95',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'grid',
      isSoldOut: false,
    },
  },
);

export interface IProductCardData {
  readonly id: string;
  readonly name: string;
  readonly href?: string | undefined;
  readonly imageUrl?: string | null | undefined;
  readonly brandName?: string | undefined;
  readonly priceVnd: number;
  readonly salePriceVnd?: number | undefined;
  readonly memberPriceVnd?: number | undefined;
  readonly discountPercent?: number | undefined;
  readonly fromPriceVnd?: number | undefined;
  readonly rating?: number | undefined;
  readonly reviewCount?: number | undefined;
  readonly soldCount?: number | undefined;
  readonly stock?: number | undefined;
  readonly isSoldOut?: boolean | undefined;
  readonly isFreeShipping?: boolean | undefined;
  readonly discountEndsAt?: string | Date | null | undefined;
  readonly conditionBadge?: string | undefined;
  readonly conditionTone?: NonNullable<IBadgeProps['tone']> | undefined;
  readonly tags?: readonly string[] | undefined;
}

export interface IProductCardLinkProps {
  readonly href: string;
  readonly className: string;
  readonly 'aria-label'?: string | undefined;
  readonly children: ReactNode;
}

export interface IProductCardLabels {
  readonly soldOutBadge: string;
  readonly outOfStockStatus: string;
  readonly freeShipping: string;
  readonly addToCart: string;
  readonly addedToCart: string;
  readonly saveProduct: (name: string) => string;
  readonly unsaveProduct: (name: string) => string;
  readonly soldCount: (formattedCount: string) => string;
  readonly scarceStock: (stock: number) => string;
  readonly fromPrice: (formattedPrice: string) => string;
  readonly otherConditionsInStock: string;
  readonly endsIn: string;
  readonly daysUnit: string;
  readonly ratingLabel: (rating: number, reviewCount: number) => string;
  readonly priceLabels?: Partial<IPriceTagLabels> | undefined;
}

const getDefaultLabels = (locale: UiLocale): IProductCardLabels =>
  locale === 'en'
    ? {
        soldOutBadge: 'Sold out',
        outOfStockStatus: 'Out of stock',
        freeShipping: 'Free shipping',
        addToCart: 'Add to bag',
        addedToCart: 'Added!',
        saveProduct: (name) => `Save ${name}`,
        unsaveProduct: (name) => `Remove ${name} from saved`,
        soldCount: (formattedCount) => `${formattedCount} sold`,
        scarceStock: (stock) => `Only ${stock} left`,
        fromPrice: (formattedPrice) => `From ${formattedPrice}`,
        otherConditionsInStock: 'Other conditions in stock',
        endsIn: 'Ends in',
        daysUnit: 'd',
        ratingLabel: (rating, reviewCount) => `Rated ${rating} out of 5 by ${reviewCount} buyers`,
      }
    : {
        soldOutBadge: 'Hết hàng',
        outOfStockStatus: 'Tạm hết hàng',
        freeShipping: 'Freeship',
        addToCart: 'Thêm vào giỏ',
        addedToCart: 'Đã thêm!',
        saveProduct: (name) => `Lưu ${name}`,
        unsaveProduct: (name) => `Bỏ lưu ${name}`,
        soldCount: (formattedCount) => `Đã bán ${formattedCount}`,
        scarceStock: (stock) => `Chỉ còn ${stock}`,
        fromPrice: (formattedPrice) => `Từ ${formattedPrice}`,
        otherConditionsInStock: 'Còn tình trạng khác',
        endsIn: 'Kết thúc sau',
        daysUnit: ' ngày',
        ratingLabel: (rating, reviewCount) => `${rating} trên 5 sao từ ${reviewCount} người mua`,
      };

export interface IProductCardProps
  extends
    Omit<ComponentPropsWithRef<'article'>, 'children'>,
    Omit<VariantProps<typeof productCardVariants>, 'isSoldOut'> {
  readonly product: IProductCardData;
  readonly locale?: UiLocale | undefined;
  /** The place in a list of best sellers, shown before the other badges. */
  readonly rank?: number | undefined;
  readonly isSaved?: boolean | undefined;
  readonly isSaveBusy?: boolean | undefined;
  readonly isAdded?: boolean | undefined;
  readonly onToggleSave?: ((product: IProductCardData) => void) | undefined;
  /** Answers whether it went into the bag. */
  readonly onAddToCart?: ((product: IProductCardData) => boolean) | undefined;
  readonly renderLink?: ((props: IProductCardLinkProps) => ReactNode) | undefined;
  readonly footerAction?: ReactNode | undefined;
  readonly labels?: Partial<IProductCardLabels> | undefined;
  readonly imageSizes?: string | undefined;
  readonly isPriorityImage?: boolean | undefined;
}

export const ProductCard = ({
  product,
  locale = 'vi',
  variant = 'grid',
  rank,
  isSaved = false,
  isSaveBusy = false,
  isAdded,
  onToggleSave,
  onAddToCart,
  renderLink,
  footerAction,
  labels,
  imageSizes = DEFAULT_IMAGE_SIZES,
  isPriorityImage = false,
  className,
  ...rest
}: IProductCardProps): JSX.Element => {
  const [isLocalAdded, setIsLocalAdded] = useState(false);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (addedTimerRef.current !== null) {
        clearTimeout(addedTimerRef.current);
      }
    },
    [],
  );

  const defaults = getDefaultLabels(locale);
  const resolvedLabels: IProductCardLabels = {
    soldOutBadge: labels?.soldOutBadge ?? defaults.soldOutBadge,
    outOfStockStatus: labels?.outOfStockStatus ?? defaults.outOfStockStatus,
    freeShipping: labels?.freeShipping ?? defaults.freeShipping,
    addToCart: labels?.addToCart ?? defaults.addToCart,
    addedToCart: labels?.addedToCart ?? defaults.addedToCart,
    saveProduct: labels?.saveProduct ?? defaults.saveProduct,
    unsaveProduct: labels?.unsaveProduct ?? defaults.unsaveProduct,
    soldCount: labels?.soldCount ?? defaults.soldCount,
    scarceStock: labels?.scarceStock ?? defaults.scarceStock,
    fromPrice: labels?.fromPrice ?? defaults.fromPrice,
    otherConditionsInStock: labels?.otherConditionsInStock ?? defaults.otherConditionsInStock,
    endsIn: labels?.endsIn ?? defaults.endsIn,
    daysUnit: labels?.daysUnit ?? defaults.daysUnit,
    ratingLabel: labels?.ratingLabel ?? defaults.ratingLabel,
    priceLabels: labels?.priceLabels,
  };

  const isOutOfStock = Boolean(product.isSoldOut) || (product.stock !== undefined && product.stock <= 0);
  const priceVnd = normalizeWholeVnd(product.priceVnd);
  const saleVnd = product.salePriceVnd !== undefined ? normalizeWholeVnd(product.salePriceVnd) : null;
  const isOnSale = priceVnd !== null && saleVnd !== null && saleVnd >= 0 && saleVnd < priceVnd;
  const resolvedDiscountPercent =
    product.discountPercent !== undefined
      ? Math.round(product.discountPercent)
      : isOnSale
        ? Math.round(((priceVnd - saleVnd) / priceVnd) * 100)
        : 0;
  const hasDiscountBadge = !isOutOfStock && product.fromPriceVnd === undefined && resolvedDiscountPercent > 0;
  const hasConditionBadge = typeof product.conditionBadge === 'string' && product.conditionBadge.trim().length > 0;
  const hasFreeShipping = !isOutOfStock && Boolean(product.isFreeShipping);
  const hasTags = product.tags !== undefined && product.tags.length > 0;
  const hasBrand = typeof product.brandName === 'string' && product.brandName.trim().length > 0;
  const hasRating =
    product.rating !== undefined && product.rating > 0 && product.reviewCount !== undefined && product.reviewCount > 0;
  const hasSoldCount = product.soldCount !== undefined && product.soldCount > 0;
  const isScarce =
    !isOutOfStock && product.stock !== undefined && product.stock > 0 && product.stock <= SCARCE_STOCK_LIMIT;
  const hasFromPrice = product.fromPriceVnd !== undefined;

  const countdown = useCountdown(!isOutOfStock && isOnSale ? product.discountEndsAt : null);
  const isCountdownSoon = countdown !== null && countdown.leftMs < THREE_DAYS_MS;

  const isCurrentlyAdded = isAdded ?? isLocalAdded;
  const hasFooterAction = footerAction !== undefined && footerAction !== null && footerAction !== false;
  const hasHref = typeof product.href === 'string' && product.href.trim().length > 0;

  const renderCardLink = (linkClassName: string, children: ReactNode, ariaLabel?: string): ReactNode => {
    if (!hasHref) {
      return <div className={linkClassName}>{children}</div>;
    }
    if (renderLink !== undefined) {
      return renderLink({
        href: product.href,
        className: linkClassName,
        'aria-label': ariaLabel,
        children,
      });
    }
    return (
      <a href={product.href} className={linkClassName} aria-label={ariaLabel}>
        {children}
      </a>
    );
  };

  const handleAddToCartClick = (event: MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    if (onAddToCart === undefined || isOutOfStock) {
      return;
    }
    const hasBeenAdded = onAddToCart(product);
    if (hasBeenAdded && isAdded === undefined) {
      setIsLocalAdded(true);
      if (addedTimerRef.current !== null) {
        clearTimeout(addedTimerRef.current);
      }
      addedTimerRef.current = setTimeout(() => {
        setIsLocalAdded(false);
      }, ADDED_FEEDBACK_MS);
    }
  };

  const stageContent = (
    <>
      <Image
        src={product.imageUrl}
        alt={product.name}
        isStage
        fit="contain"
        aspectRatio="square"
        isFill
        isPriority={isPriorityImage}
        sizes={imageSizes}
        containerClassName="w-full"
        className={cn(
          'p-3 transition-transform duration-300 ease-mu group-hover:scale-[1.025] motion-reduce:transform-none',
          isOutOfStock && 'opacity-70 grayscale-[0.35]',
        )}
      />

      {(rank !== undefined || hasConditionBadge || isOutOfStock || hasDiscountBadge) && (
        <div className="pointer-events-none absolute top-2.5 right-14 left-2.5 z-10 flex flex-wrap items-start gap-1.5">
          {rank !== undefined && (
            <span
              data-rank={rank}
              className="inline-grid h-[22px] min-w-7 place-items-center rounded-md bg-navy-900 px-1.5 text-[12px] font-semibold text-gold tabular-nums"
            >
              {String(rank).padStart(2, '0')}
            </span>
          )}
          {hasConditionBadge && (
            <Badge
              tone={product.conditionTone ?? 'navy'}
              appearance="soft"
              size="sm"
              className="bg-surface/95 shadow-mu-sm backdrop-blur-xs dark:bg-boxdark/95"
            >
              {product.conditionBadge}
            </Badge>
          )}
          {isOutOfStock && (
            <Badge tone="neutral" appearance="solid" size="sm">
              {resolvedLabels.soldOutBadge}
            </Badge>
          )}
          {hasDiscountBadge && (
            <Badge tone="sale" appearance="solid" size="sm">
              -{resolvedDiscountPercent}%
            </Badge>
          )}
        </div>
      )}

      {hasFreeShipping && (
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-lg bg-surface/95 px-2 py-1 text-[11px] font-semibold text-brand-deep shadow-mu-sm dark:bg-boxdark/95 dark:text-brand-glow">
          <Icon name="truck" size={14} />
          {resolvedLabels.freeShipping}
        </span>
      )}
    </>
  );

  return (
    <article
      data-sold-out={isOutOfStock ? 'true' : undefined}
      className={cn(productCardVariants({ variant, isSoldOut: isOutOfStock }), className)}
      {...rest}
    >
      <div className="relative overflow-hidden">
        {renderCardLink(
          'relative block overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand',
          stageContent,
          product.name,
        )}

        {onToggleSave !== undefined && (
          <IconButton
            variant="secondary"
            size="md"
            shape="circle"
            aria-pressed={isSaved}
            aria-label={isSaved ? resolvedLabels.unsaveProduct(product.name) : resolvedLabels.saveProduct(product.name)}
            disabled={isSaveBusy}
            aria-busy={isSaveBusy ? true : undefined}
            onClick={() => {
              onToggleSave(product);
            }}
            className={cn(
              'group/save absolute top-2 right-2 z-20 border-line bg-surface/95 shadow-mu-sm backdrop-blur-xs hover:scale-105 hover:border-sale/40 hover:bg-surface active:scale-95 dark:border-strokedark dark:bg-boxdark/95',
              isSaved && 'border-sale/30 text-sale',
            )}
          >
            <Icon
              name="heart"
              size={18}
              strokeWidth={2}
              className={cn(
                'transition-colors duration-150 ease-mu',
                isSaved
                  ? 'fill-sale text-sale'
                  : 'fill-transparent text-ink group-hover/save:text-sale dark:text-bodydark1',
              )}
            />
          </IconButton>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-4">
        {hasTags && (
          <div className="flex flex-wrap gap-1.5">
            {product.tags.map((tag, index) => (
              <span
                key={`${tag}-${index}`}
                className="rounded-md bg-fill px-2 py-0.5 text-[11px] font-semibold text-ink-muted dark:bg-meta-4 dark:text-bodydark1"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <h3 className="text-[14.5px] leading-[1.35] font-semibold text-ink dark:text-white">
          {renderCardLink(
            'line-clamp-2 transition-colors hover:text-brand-deep hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:text-brand-glow',
            product.name,
          )}
        </h3>

        {(hasBrand || hasRating) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted dark:text-bodydark2">
            {hasBrand ? <span className="truncate">{product.brandName}</span> : <span />}
            {hasRating && (
              <Rating
                value={product.rating}
                reviewCount={product.reviewCount}
                shouldShowValue
                size="sm"
                locale={locale}
                label={resolvedLabels.ratingLabel(product.rating, product.reviewCount)}
              />
            )}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-1.5 pt-1">
          {hasFromPrice ? (
            <div className="flex flex-col gap-0.5 tabular-nums">
              <strong className="text-[17px] leading-snug font-semibold text-sale dark:text-red-400">
                {resolvedLabels.fromPrice(formatVnd(product.fromPriceVnd, locale))}
              </strong>
              <small className="text-xs text-muted dark:text-bodydark2">{resolvedLabels.otherConditionsInStock}</small>
            </div>
          ) : (
            <PriceTag
              priceVnd={product.priceVnd}
              salePriceVnd={product.salePriceVnd}
              memberPriceVnd={product.memberPriceVnd}
              discountPercent={product.discountPercent}
              shouldShowDiscountBadge={false}
              size="card"
              locale={locale}
              labels={resolvedLabels.priceLabels}
            />
          )}

          <div className="flex flex-col gap-1">
            {isOutOfStock ? (
              <div>
                <StatusBadge status="cancelled" label={resolvedLabels.outOfStockStatus} hasDot size="sm" />
              </div>
            ) : (
              (hasSoldCount || isScarce) && (
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted dark:text-bodydark2">
                  {hasSoldCount && (
                    <span className="tabular-nums">
                      {resolvedLabels.soldCount(formatCompactCount(product.soldCount, locale))}
                    </span>
                  )}
                  {isScarce && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-sale dark:text-red-300">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sale" />
                      {resolvedLabels.scarceStock(product.stock)}
                    </span>
                  )}
                </p>
              )
            )}

            {isCountdownSoon && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sale dark:text-red-300">
                <Icon name="clock" size={13} />
                <span>{resolvedLabels.endsIn}</span>
                <strong className="font-semibold tabular-nums">
                  {countdown.days > 0 ? `${countdown.days}${resolvedLabels.daysUnit} ` : ''}
                  {countdown.clock}
                </strong>
              </p>
            )}
          </div>
        </div>

        {(hasFooterAction || onAddToCart !== undefined) && (
          <div className="mt-1 pt-1">
            {hasFooterAction ? (
              footerAction
            ) : (
              <Button
                variant={isCurrentlyAdded ? 'navy' : 'primary'}
                size="sm"
                isFullWidth
                className="gap-1.5 px-2 whitespace-nowrap max-sm:text-[13px]"
                disabled={isOutOfStock}
                leadingIcon={<Icon name={isCurrentlyAdded ? 'check' : 'bag'} size={15} />}
                aria-label={`${isCurrentlyAdded ? resolvedLabels.addedToCart : resolvedLabels.addToCart} ${product.name}`}
                onClick={handleAddToCartClick}
              >
                {isCurrentlyAdded ? resolvedLabels.addedToCart : resolvedLabels.addToCart}
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
