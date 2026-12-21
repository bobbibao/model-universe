'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import ProductImage from '@/components/ProductImage';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { formatVND } from '@/shared/server/utils/utils';
import { orderBenefits } from '@/core/client/features/account/components/orderBenefits';
import { formatOrderAddress } from '@/core/client/features/account/components/OrderDetails';
import type { Order } from '@/shared/types/order';
import { copyText } from '@/shared/client/utils/copyText';

const Line = ({ label, value, muted, strong }: { label: string; value: string; muted?: boolean; strong?: boolean }) => (
  <div className={`order-sheet-line${strong ? ' is-total' : ''}`}>
    <dt>{label}</dt>
    <dd className={muted ? 'is-muted' : ''}>{value}</dd>
  </div>
);

// Staff view of what was bought and what is owed: the lines, every discount, the total, and how it is paid.
export function AdminOrderItems({ order }: { order: Order }) {
  const t = useTranslations('checkout'),
    benefitText = useTranslations('checkout.orderBenefits'),
    tierNames = useTranslations('tiers'),
    locale = useLocale();
  const conditionTypes = useProductConditions();
  const money = (amount: number) => formatVND(amount, locale);
  const benefits = orderBenefits(order);
  const prepaid = order.prepaidVnd || 0;
  const cancelled = order.status === 'CANCELLED';
  const items = order.items || [];
  return (
    <section className="mu-panel order-sheet" aria-labelledby="order-items-title">
      <header className="order-sheet-head">
        <h2 id="order-items-title">Sản phẩm</h2>
        <span>{items.reduce((sum, item) => sum + item.quantity, 0)} món</span>
      </header>
      <ul className="order-sheet-items">
        {items.map((item) => (
          <li key={item.id}>
            <div className="order-sheet-thumb">
              <ProductImage src={item.imageUrl} alt={item.productName} sizes="64px" className="object-contain" />
            </div>
            <div className="min-w-0">
              <Link href={`/shop/product/${item.productId}`} className="order-sheet-name">
                {item.productName}
              </Link>
              <p className="order-sheet-meta">
                {[
                  typeof item.modelSnapshot?.scale === 'string' ? item.modelSnapshot.scale : '',
                  item.modelSnapshot?.condition ? conditionTypes.label(String(item.modelSnapshot.condition)) : '',
                  `${item.quantity} × ${money(item.unitPrice)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <p className="order-sheet-amount">{money(item.quantity * item.unitPrice)}</p>
          </li>
        ))}
      </ul>
      <dl className="order-sheet-totals">
        <Line label={t('subtotal')} value={money(order.subtotal)} />
        {benefits.voucher && (
          <Line
            label={benefitText('voucher', { code: benefits.voucher.code ?? '' })}
            value={`−${money(benefits.voucher.amountVnd)}`}
          />
        )}
        {benefits.rank && (
          <Line
            label={benefitText('rank', { tier: tierNames(benefits.rank.tier) })}
            value={`−${money(benefits.rank.amountVnd)}`}
          />
        )}
        <Line label={t('shippingFee')} value={order.shippingFee > 0 ? money(order.shippingFee) : t('free')} />
        {benefits.freeship && (
          <Line
            label={benefitText('freeship', { code: benefits.freeship.code ?? '' })}
            value={`−${money(benefits.freeship.amountVnd)}`}
          />
        )}
        <Line label={t('total')} value={money(order.total)} strong />
        {prepaid > 0 && !cancelled && (
          <>
            <Line label={t('prepaid')} value={`−${money(prepaid)}`} />
            <Line
              label={t('codBalance')}
              value={money(order.paymentStatus === 'PAID' ? 0 : Math.max(0, order.total - prepaid))}
              strong
            />
          </>
        )}
        {prepaid > 0 && cancelled && (
          <Line
            label={t('refundLabel')}
            value={`${money(prepaid)} · ${t(
              order.prepayments?.some((row) => row.kind === 'refund') ? 'refunded' : 'refundPending',
            )}`}
          />
        )}
      </dl>
      {(benefits.earnedPoints ?? 0) > 0 && !cancelled && (
        <p className="order-sheet-foot">{benefitText('points', { points: benefits.earnedPoints! })}</p>
      )}
    </section>
  );
}

// Who receives the parcel, with the phone ready to call or copy.
export function AdminRecipient({ order }: { order: Order }) {
  const t = useTranslations('checkout');
  const address = formatOrderAddress(order);
  const copy = (label: string, value: string) =>
    void copyText(value, {
      done: `Đã sao chép ${label}.`,
      failed: `Không sao chép được ${label}. Hãy chọn và sao chép thủ công.`,
    });
  return (
    <section className="mu-panel order-sheet" aria-labelledby="order-recipient-title">
      <header className="order-sheet-head">
        <h2 id="order-recipient-title">{t('shippingTitle')}</h2>
      </header>
      <dl className="order-recipient">
        <div>
          <dt>Người nhận</dt>
          <dd>{order.recipientName || '—'}</dd>
        </div>
        <div>
          <dt>Điện thoại</dt>
          <dd>
            {order.phone ? (
              <>
                <a href={`tel:${order.phone}`} className="tabular-nums">
                  {order.phone}
                </a>
                <button
                  type="button"
                  className="order-copy"
                  onClick={() => copy('số điện thoại', order.phone)}
                  aria-label="Sao chép số điện thoại"
                >
                  Sao chép
                </button>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className="is-wide">
          <dt>Địa chỉ</dt>
          <dd>
            {address || '—'}
            {address && (
              <button
                type="button"
                className="order-copy"
                onClick={() => copy('địa chỉ', address)}
                aria-label="Sao chép địa chỉ"
              >
                Sao chép
              </button>
            )}
          </dd>
        </div>
        {order.note && (
          <div className="is-wide">
            <dt>{t('note')}</dt>
            <dd className="order-recipient-note">{order.note}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
