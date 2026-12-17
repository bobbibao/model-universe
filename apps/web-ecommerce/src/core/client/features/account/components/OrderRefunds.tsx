'use client';

import { useLocale, useTranslations } from 'next-intl';
import RefundRequest, { RefundHistory } from '@/core/client/features/finance/RefundRequest';
import { formatVND } from '@/shared/server/utils/utils';
import type { Order } from '@/shared/types/order';

// The money of a cancelled order: its refund records and, unless the shop refunds the paying account by itself, a
// request where the customer names the account to refund. A person with Finance permission approves the request
// (never its requester) and it completes only when the bank confirms the transfer.
export default function OrderRefunds({ order, onUpdated }: { order: Order; onUpdated: () => void }) {
  const t = useTranslations('refundRequest'),
    locale = useLocale();
  const refunds = order.refunds || [];
  const refunded = (order.prepayments || [])
    .filter((row) => row.kind === 'refund')
    .reduce((sum, row) => sum + Number(row.amountVnd), 0);
  const reserved = refunds
    .filter((row) => ['requested', 'approved'].includes(row.status))
    .reduce((sum, row) => sum + Number(row.amountVnd), 0);
  const open = Math.max(0, (order.prepaidVnd || 0) - refunded - reserved);
  return (
    <div className="space-y-3">
      {refunds.length > 0 && <RefundHistory operations={refunds} />}
      {open > 0 &&
        (order.refundToSource ? (
          <p className="mu-note">{t('toSourceAuto', { amount: formatVND(open, locale) })}</p>
        ) : (
          <RefundRequest
            key={`order-refund-${order.id}-${refunds.length}`}
            endpoint={`/orders/${order.id}/refund-request`}
            maximum={open}
            fixedAmount
            onUpdated={onUpdated}
          />
        ))}
    </div>
  );
}
