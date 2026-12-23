import type { ComponentPropsWithRef, JSX, ReactNode } from 'react';
import { Divider } from '../../atoms/divider';
import { Icon } from '../../atoms/icon';
import { Image } from '../../atoms/image';
import { Money } from '../../atoms/money';
import { cn } from '../../lib/cn';
import { normalizeWholeVnd, type UiLocale } from '../../lib/format-vnd';

const MAX_VISIBLE_THUMBS = 4;

export const ORDER_FULFILLMENT_MODES = ['courier', 'pickup'] as const;

export type OrderFulfillmentMode = (typeof ORDER_FULFILLMENT_MODES)[number];

export interface IOrderSummaryItem {
  readonly id: string;
  readonly name: string;
  readonly imageUrl?: string | null | undefined;
  readonly quantity: number;
}

export interface IOrderSummaryLine {
  readonly id?: string | undefined;
  readonly label: string;
  readonly amountVnd: number;
}

export interface IOrderSummaryLabels {
  readonly itemCount: (count: number) => string;
  readonly deliverTo: string;
  readonly collectAt: string;
  readonly defaultShipping: string;
  readonly pickupNoShipping: string;
  readonly parcels: (count: number) => string;
  readonly freeShipping: string;
  readonly goodsSubtotal: string;
  readonly total: string;
  readonly upfrontDue: string;
  readonly remainingCourier: string;
  readonly remainingPickup: string;
  readonly nothingDue: string;
  readonly earnedPoints: (points: number) => string;
}

const getDefaultLabels = (locale: UiLocale): IOrderSummaryLabels =>
  locale === 'en'
    ? {
        itemCount: (count) => (count === 1 ? '1 item' : `${count} items`),
        deliverTo: 'Deliver to',
        collectAt: 'Collect at store',
        defaultShipping: 'Courier delivery',
        pickupNoShipping: 'Store pickup',
        parcels: (count) => `${count} parcels`,
        freeShipping: 'Free',
        goodsSubtotal: 'Goods subtotal',
        total: 'Order total',
        upfrontDue: 'Pay now',
        remainingCourier: 'Pay on delivery (COD)',
        remainingPickup: 'Pay at store',
        nothingDue: 'None',
        earnedPoints: (points) => `Earn +${points.toLocaleString('en-GB')} loyalty points on completion`,
      }
    : {
        itemCount: (count) => `${count} sản phẩm`,
        deliverTo: 'Giao đến',
        collectAt: 'Nhận tại cửa hàng',
        defaultShipping: 'Giao hàng tận nơi',
        pickupNoShipping: 'Nhận tại cửa hàng',
        parcels: (count) => `${count} kiện`,
        freeShipping: 'Miễn phí',
        goodsSubtotal: 'Tiền hàng',
        total: 'Tổng cộng',
        upfrontDue: 'Thanh toán trước',
        remainingCourier: 'Còn lại khi nhận (COD)',
        remainingPickup: 'Còn lại tại cửa hàng',
        nothingDue: 'Không còn',
        earnedPoints: (points) => `Tích +${points.toLocaleString('vi-VN')} điểm thành viên khi hoàn tất đơn`,
      };

export interface IOrderSummaryProps extends Omit<ComponentPropsWithRef<'section'>, 'children' | 'title'> {
  readonly title?: ReactNode | undefined;
  readonly items: readonly IOrderSummaryItem[];
  readonly itemCount: number;
  readonly fulfillmentMode: OrderFulfillmentMode;
  readonly recipient: string;
  readonly address: string;
  readonly visitNote?: string | undefined;
  readonly carrierName?: string | null | undefined;
  readonly parcelCount?: number | undefined;
  readonly shippingFeeVnd: number;
  readonly goodsSubtotalVnd?: number | undefined;
  readonly discountLines?: readonly IOrderSummaryLine[] | undefined;
  readonly totalVnd: number;
  readonly upfrontDueVnd: number;
  readonly remainingBalanceVnd: number;
  readonly earnedPoints?: number | undefined;
  readonly footerNote?: ReactNode | undefined;
  readonly action?: ReactNode | undefined;
  readonly locale?: UiLocale | undefined;
  readonly labels?: Partial<IOrderSummaryLabels> | undefined;
}

const isNothingToPay = (amountVnd: number): boolean => {
  const wholeVnd = normalizeWholeVnd(amountVnd);
  return wholeVnd !== null && wholeVnd <= 0;
};

export const OrderSummary = ({
  title,
  items,
  itemCount,
  fulfillmentMode,
  recipient,
  address,
  visitNote,
  carrierName,
  parcelCount,
  shippingFeeVnd,
  goodsSubtotalVnd,
  discountLines,
  totalVnd,
  upfrontDueVnd,
  remainingBalanceVnd,
  earnedPoints,
  footerNote,
  action,
  locale = 'vi',
  labels,
  className,
  ...rest
}: IOrderSummaryProps): JSX.Element => {
  const defaults = getDefaultLabels(locale);
  const resolvedLabels: IOrderSummaryLabels = {
    itemCount: labels?.itemCount ?? defaults.itemCount,
    deliverTo: labels?.deliverTo ?? defaults.deliverTo,
    collectAt: labels?.collectAt ?? defaults.collectAt,
    defaultShipping: labels?.defaultShipping ?? defaults.defaultShipping,
    pickupNoShipping: labels?.pickupNoShipping ?? defaults.pickupNoShipping,
    parcels: labels?.parcels ?? defaults.parcels,
    freeShipping: labels?.freeShipping ?? defaults.freeShipping,
    goodsSubtotal: labels?.goodsSubtotal ?? defaults.goodsSubtotal,
    total: labels?.total ?? defaults.total,
    upfrontDue: labels?.upfrontDue ?? defaults.upfrontDue,
    remainingCourier: labels?.remainingCourier ?? defaults.remainingCourier,
    remainingPickup: labels?.remainingPickup ?? defaults.remainingPickup,
    nothingDue: labels?.nothingDue ?? defaults.nothingDue,
    earnedPoints: labels?.earnedPoints ?? defaults.earnedPoints,
  };

  const isCourier = fulfillmentMode === 'courier';
  const visibleItems = items.slice(0, MAX_VISIBLE_THUMBS);
  const overflowCount = Math.max(0, items.length - visibleItems.length);
  const hasOverflow = overflowCount > 0;
  const hasTitle = title !== undefined && title !== null && title !== false && title !== '';
  const hasVisitNote = typeof visitNote === 'string' && visitNote.trim().length > 0;
  const hasCarrierName = typeof carrierName === 'string' && carrierName.trim().length > 0;
  const hasMultipleParcels = isCourier && parcelCount !== undefined && parcelCount > 1;
  // An amount that is not a number is neither free nor paid: it shows a dash.
  const isFreeShipping = isNothingToPay(shippingFeeVnd);
  const hasGoodsSubtotal = goodsSubtotalVnd !== undefined;
  const visibleDiscountLines = (discountLines ?? []).filter((line) => normalizeWholeVnd(line.amountVnd) !== 0);
  const hasDiscountLines = visibleDiscountLines.length > 0;
  const isNothingDue = isNothingToPay(remainingBalanceVnd);
  const hasEarnedPoints = earnedPoints !== undefined && earnedPoints > 0;
  const hasFooterNote = footerNote !== undefined && footerNote !== null && footerNote !== false && footerNote !== '';
  const hasAction = action !== undefined && action !== null && action !== false;

  return (
    <section
      className={cn(
        'flex flex-col gap-3.5 rounded-card border border-ivory-line bg-surface p-4 text-sm text-ink shadow-mu-sm sm:p-5 dark:border-strokedark dark:bg-boxdark dark:text-bodydark1',
        className,
      )}
      {...rest}
    >
      {hasTitle && <h2 className="text-base font-semibold text-ink dark:text-white">{title}</h2>}

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center">
          {visibleItems.map((item, index) => (
            <span
              key={item.id}
              title={`${item.quantity} × ${item.name}`}
              className={cn(
                'relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-surface bg-[#eaf0f5] dark:border-boxdark dark:bg-store-card',
                index > 0 && '-ml-2',
              )}
            >
              <Image src={item.imageUrl} alt={item.name} fit="contain" isFill sizes="48px" className="p-0.5" />
              {item.quantity > 1 && (
                <b className="absolute right-0.5 bottom-0.5 rounded-md bg-navy-950/80 px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
                  ×{item.quantity}
                </b>
              )}
            </span>
          ))}
          {hasOverflow && (
            <span className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-surface bg-fill text-xs font-semibold text-navy-900 tabular-nums dark:border-boxdark dark:bg-meta-4 dark:text-white">
              +{overflowCount}
            </span>
          )}
        </div>
        <strong className="shrink-0 text-sm font-semibold text-ink tabular-nums dark:text-white">
          {resolvedLabels.itemCount(itemCount)}
        </strong>
      </div>

      <Divider tone="ivory" />

      <div className="grid grid-cols-[18px_minmax(0,1fr)] items-start gap-2.5 text-[13.5px]">
        <Icon name={isCourier ? 'truck' : 'pin'} size={18} className="mt-0.5 text-navy-800 dark:text-navy-300" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <small className="text-xs font-medium text-muted dark:text-bodydark2">
            {isCourier ? resolvedLabels.deliverTo : resolvedLabels.collectAt}
          </small>
          <strong className="font-semibold text-ink dark:text-white">{recipient}</strong>
          <span className="text-ink-muted dark:text-bodydark1">{address}</span>
          {hasVisitNote && <span className="mt-0.5 font-semibold text-navy-800 dark:text-gold-light">{visitNote}</span>}
        </div>
      </div>

      <Divider tone="ivory" />

      <div className="grid grid-cols-[18px_minmax(0,1fr)] items-center gap-2.5 text-[13.5px]">
        <Icon name="box" size={18} className="text-navy-800 dark:text-navy-300" />
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="min-w-0 text-ink-muted dark:text-bodydark1">
            {isCourier
              ? hasCarrierName
                ? carrierName
                : resolvedLabels.defaultShipping
              : resolvedLabels.pickupNoShipping}
            {hasMultipleParcels && (
              <small className="text-xs text-muted dark:text-bodydark2"> · {resolvedLabels.parcels(parcelCount)}</small>
            )}
          </span>
          {isFreeShipping ? (
            <strong className="shrink-0 text-xs font-semibold text-brand-deep dark:text-brand-glow">
              {resolvedLabels.freeShipping}
            </strong>
          ) : (
            <Money amountVnd={shippingFeeVnd} locale={locale} size="sm" className="font-semibold" />
          )}
        </div>
      </div>

      <dl className="flex flex-col gap-2 rounded-card bg-ivory-card p-3.5 ring-1 ring-ivory-line/80 dark:bg-navy-950/60 dark:ring-strokedark">
        {hasGoodsSubtotal && (
          <div className="flex items-baseline justify-between gap-3 text-[13px] text-ink-muted dark:text-bodydark2">
            <dt>{resolvedLabels.goodsSubtotal}</dt>
            <dd>
              <Money amountVnd={goodsSubtotalVnd} locale={locale} size="sm" className="font-semibold" />
            </dd>
          </div>
        )}

        {hasDiscountLines &&
          visibleDiscountLines.map((line, index) => (
            <div
              key={line.id ?? `${line.label}-${index}`}
              className="flex items-baseline justify-between gap-3 text-[13px] text-ink-muted dark:text-bodydark2"
            >
              <dt>{line.label}</dt>
              <dd>
                <Money amountVnd={-Math.abs(line.amountVnd)} locale={locale} tone="sale" size="sm" />
              </dd>
            </div>
          ))}

        <div className="flex items-baseline justify-between gap-3 text-sm text-ink-muted dark:text-bodydark1">
          <dt className="font-medium">{resolvedLabels.total}</dt>
          <dd>
            <Money amountVnd={totalVnd} locale={locale} size="md" className="font-semibold" />
          </dd>
        </div>

        <div className="my-0.5 flex items-baseline justify-between gap-3 border-y border-dashed border-ivory-line py-2.5 dark:border-strokedark">
          <dt className="font-semibold text-navy-950 dark:text-white">{resolvedLabels.upfrontDue}</dt>
          <dd>
            <Money amountVnd={upfrontDueVnd} locale={locale} tone="brand" size="xl" />
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-3 text-sm text-ink-muted dark:text-bodydark1">
          <dt>{isCourier ? resolvedLabels.remainingCourier : resolvedLabels.remainingPickup}</dt>
          <dd>
            {isNothingDue ? (
              <span className="font-semibold text-navy-900 dark:text-bodydark1">{resolvedLabels.nothingDue}</span>
            ) : (
              <Money amountVnd={remainingBalanceVnd} locale={locale} size="md" className="font-semibold" />
            )}
          </dd>
        </div>
      </dl>

      {hasEarnedPoints && (
        <p className="flex items-center gap-2 rounded-control border border-gold/40 bg-gold-soft px-3 py-2 text-xs font-semibold text-gold-deep dark:border-gold/30 dark:bg-gold/15 dark:text-gold-light">
          <Icon name="spark" size={15} />
          <span>{resolvedLabels.earnedPoints(earnedPoints)}</span>
        </p>
      )}

      {hasFooterNote && <div className="text-xs leading-relaxed text-muted dark:text-bodydark2">{footerNote}</div>}

      {hasAction && <div className="pt-1">{action}</div>}
    </section>
  );
};
