'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { orderBenefits } from './orderBenefits';
import Link from '@/i18n/navigation';
import ProductImage from '@/components/ProductImage';
import OrderLinePrice from '@/components/Order/OrderLinePrice';
import { shownOrderPrices } from '@/shared/order-line-prices';
import { formatVND } from '@/shared/server/utils/utils';
import type { Order } from '@/shared/types/order';
import TransferInstructions from './TransferInstructions';
import OrderFulfillment from './OrderFulfillment';
import OrderPaymentQr from './OrderPaymentQr';

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 py-2 ${strong ? 'border-t border-stroke text-lg font-bold' : ''}`}>
    <span className="mu-note !mt-0">{label}</span>
    <span className={strong ? 'text-brand-hover' : ''}>{value}</span>
  </div>
);
export const formatOrderAddress = (order: Order) =>
  [order.address, order.ward, order.district, order.city].filter(Boolean).join(', ');

// Retained line snapshots stay authoritative even when the live listing changes.
// `hideItems`: the order card already lists the items above the detail.
export default function OrderDetails({
  order,
  onChange,
  hideItems = false,
}: {
  order: Order;
  onChange?: (order: Order) => void;
  hideItems?: boolean;
}) {
  const t = useTranslations('checkout'),
    benefitText = useTranslations('checkout.orderBenefits'),
    tierNames = useTranslations('tiers'),
    catalog = useTranslations('catalog'),
    locale = useLocale();
  const conditionTypes = useProductConditions();
  const money = (amount: number) => formatVND(amount, locale);
  const benefits = orderBenefits(order);
  const shown = shownOrderPrices(order.items || [], order, order.benefitSnapshot);
  // The member price is already in the item prices; the voucher line would count it twice.
  const voucher = shown.memberInPrices ? null : benefits.voucher;
  return (
    <div className="space-y-6">
      <TransferInstructions order={order} />
      {onChange && <OrderPaymentQr order={order} onChange={onChange} />}
      <OrderFulfillment order={order} onChange={onChange} compact={hideItems} />
      <ul className={`divide-y divide-slate-200${hideItems ? ' hidden' : ''}`}>
        {(order.items || []).map((item, index) => (
          <li key={item.id} className="flex flex-wrap gap-4 py-4">
            <div className="relative h-20 w-20 shrink-0">
              <ProductImage src={item.imageUrl} alt={item.productName} sizes="80px" className="object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/shop/product/${item.productId}`} className="font-semibold">
                {item.productName}
              </Link>
              <p className="mu-note">
                {typeof item.modelSnapshot?.scale === 'string' ? item.modelSnapshot.scale : ''}{' '}
                {item.modelSnapshot?.condition ? conditionTypes.label(String(item.modelSnapshot.condition)) : ''}
              </p>
              <p className="mu-note">
                {item.quantity} × {money(shown.lines[index].unitVnd)}
              </p>
            </div>
            <OrderLinePrice line={shown.lines[index]} quantity={item.quantity} money={money} />
          </li>
        ))}
      </ul>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t('shippingTitle')}</h3>
          <p className="mu-note">
            {order.recipientName}
            <br />
            {order.phone}
            <br />
            {formatOrderAddress(order)}
          </p>
          {order.note && (
            <p className="mu-note whitespace-pre-line">
              {t('note')}: {order.note}
            </p>
          )}
          <p className={`mu-note${order.status === 'CANCELLED' ? ' hidden' : ''}`}>
            {order.paymentSource === 'CASH'
              ? locale === 'vi'
                ? 'Tiền mặt đã xác nhận'
                : 'Verified cash payment'
              : t(
                  order.paymentSource === 'BANK_TRANSFER'
                    ? 'bankTransfer'
                    : order.paymentSource === 'TRANSFER_PLUS_COD'
                      ? 'mixedPayment'
                      : 'cod',
                )}{' '}
            · {t(`paymentStatus.${order.paymentStatus}`)}
          </p>
        </div>
        <div>
          <Row label={t('subtotal')} value={money(shown.subtotalVnd)} />
          {voucher && (
            <Row label={benefitText('voucher', { code: voucher.code ?? '' })} value={`-${money(voucher.amountVnd)}`} />
          )}
          {benefits.rank && (
            <Row
              label={benefitText('rank', { tier: tierNames(benefits.rank.tier) })}
              value={`-${money(benefits.rank.amountVnd)}`}
            />
          )}
          <Row label={t('shippingFee')} value={order.shippingFee > 0 ? money(order.shippingFee) : t('free')} />
          {benefits.freeship && (
            <Row
              label={benefitText('freeship', { code: benefits.freeship.code ?? '' })}
              value={`-${money(benefits.freeship.amountVnd)}`}
            />
          )}
          {!voucher && !benefits.rank && !benefits.freeship && <Row label={t('discount')} value={t('noDiscount')} />}
          <Row label={t('total')} value={money(order.total)} strong />
          {(benefits.earnedPoints ?? 0) > 0 && order.status !== 'CANCELLED' && (
            <p className="mu-note">{benefitText('points', { points: benefits.earnedPoints! })}</p>
          )}
          {order.paymentPlan && !order.directSale && order.status !== 'CANCELLED' && (
            <Row
              label={t(order.paymentPlan === 'full' ? 'payment.fullDue' : 'payment.depositDue')}
              value={`${money(order.upfrontDueVnd || 0)} · ${t((order.prepaidVnd || 0) >= (order.upfrontDueVnd || 0) ? 'payment.received' : 'payment.awaiting')}`}
            />
          )}
          {(order.prepaidVnd || 0) > 0 && order.status !== 'CANCELLED' && (
            <>
              <Row label={t('prepaid')} value={money(order.prepaidVnd || 0)} />
              <Row
                label={t('codBalance')}
                value={money(order.paymentStatus === 'PAID' ? 0 : Math.max(0, order.total - (order.prepaidVnd || 0)))}
              />
            </>
          )}
          {/* A cancelled order owes nothing; money received is refunded by the shop. */}
          {(order.prepaidVnd || 0) > 0 && order.status === 'CANCELLED' && (
            <Row
              label={t('refundLabel')}
              value={`${money(order.prepaidVnd || 0)} · ${t(
                order.prepayments?.some((row) => row.kind === 'refund')
                  ? 'refunded'
                  : // Without refund to the paying account, nothing moves until the customer names an account.
                    order.refundToSource || (order.refunds || []).some((row) => row.status !== 'rejected')
                    ? 'refundPending'
                    : 'refundNeedsAccount',
              )}`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
