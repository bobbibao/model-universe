'use client';

import { useTranslations } from 'next-intl';
import { RefundHistory } from '@/features/requests/components/refund-history';
import { RefundFormIsland } from '@/features/requests/islands/refund-form.island';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Order } from '../order';

export interface IOrderRefundsIslandProps {
  readonly order: Order;
  readonly onChanged: () => Promise<void>;
}

/** The money of a cancelled order. The shop pays it back to the account that paid, or to one the customer names. */
export const OrderRefundsIsland = ({ order, onChanged }: IOrderRefundsIslandProps) => {
  const t = useTranslations('refundRequest');
  const { money } = useShopFormat();
  const { id: orderId, refunds, refundableVnd, isRefundedToSource } = order;
  return (
    <div className="space-y-3">
      {refunds.length > 0 && <RefundHistory refunds={refunds} />}
      {refundableVnd > 0 && isRefundedToSource && (
        <p className="mu-note">{t('toSourceAuto', { amount: money(refundableVnd) })}</p>
      )}
      {refundableVnd > 0 && !isRefundedToSource && (
        <RefundFormIsland
          key={refunds.length}
          maxVnd={refundableVnd}
          isAmountFixed
          onSend={async (body, requestKey) => {
            const params = { path: { orderId }, header: { 'idempotency-key': requestKey } };
            await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/refunds', { params, body }));
            await onChanged();
          }}
        />
      )}
    </div>
  );
};
