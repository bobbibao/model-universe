'use client';

import { useTranslations } from 'next-intl';
import { AmountList } from '@/features/checkout/components/amount-list';
import { useShopFormat } from '@/lib/use-shop-format';
import { isAwaitingPayment, type Order } from '../order';

export const OrderAmounts = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('orders');
  const { money } = useShopFormat();
  const { subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd, totalVnd, prepaidVnd } = order;
  const { upfrontDueVnd, outstandingVnd } = order;
  const isPickup = order.fulfillmentMethod === 'DIRECT_MEETING';

  return (
    <AmountList
      rows={[
        { key: 'goods', label: t('goods'), value: money(subtotalVnd) },
        ...(discountVnd > 0
          ? [{ key: 'discount', label: t('discount'), value: `−${money(discountVnd)}`, tone: 'saving' } as const]
          : []),
        { key: 'shipping', label: t('shipping'), value: isPickup ? t('free') : money(shippingFeeVnd) },
        ...(shippingDiscountVnd > 0
          ? [
              {
                key: 'shippingDiscount',
                label: t('shippingDiscount'),
                value: `−${money(shippingDiscountVnd)}`,
                tone: 'saving',
              } as const,
            ]
          : []),
        { key: 'total', label: t('total'), value: money(totalVnd), tone: 'total' },
        ...(isAwaitingPayment(order)
          ? [{ key: 'due', label: t('upfrontDue'), value: money(upfrontDueVnd) }]
          : prepaidVnd > 0
            ? [{ key: 'paid', label: t('paid'), value: money(prepaidVnd) }]
            : []),
        ...(outstandingVnd > 0 && outstandingVnd < totalVnd
          ? [{ key: 'outstanding', label: t('outstanding'), value: money(outstandingVnd) }]
          : []),
      ]}
    />
  );
};
