import { formatDateTime, formatVnd, FormPageSection, Money, Skeleton } from '@mu/ui';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '../../components/alert';
import { problemMessage } from '../../lib/api-problem';
import type { Order } from '../orders/order';
import { loadSaleRefunds, type SaleRefunds } from './refund';
import { SaleRefundForm } from './sale-refund-form';

interface ISaleRefundSectionProps {
  readonly order: Order;
  readonly onChanged: () => Promise<void>;
}

/** What already went back for a delivered order, and how much still may. */
export const SaleRefundSection = ({ order, onChanged }: ISaleRefundSectionProps) => {
  const [known, setKnown] = useState<SaleRefunds>();
  const [problem, setProblem] = useState<string>();
  const { id } = order;

  const load = useCallback(async (): Promise<void> => {
    try {
      setKnown(await loadSaleRefunds(id));
      setProblem(undefined);
    } catch (error) {
      setProblem(problemMessage(error));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <FormPageSection title="Hoàn tiền sau khi giao">
      {problem ? <Alert>{problem}</Alert> : null}
      {!known && !problem ? <Skeleton className="h-16 rounded-control" /> : null}
      {known ? (
        <>
          <ul className="divide-y divide-ivory-line text-sm empty:hidden dark:divide-strokedark">
            {known.refunds.map(
              ({ id: refundId, merchandiseVnd, shippingVnd, externalReference, reason, createdAt }) => (
                <li key={refundId} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
                  <p className="font-medium">
                    Đã hoàn <Money amountVnd={merchandiseVnd + shippingVnd} size="sm" />
                  </p>
                  <p className="wrap-anywhere text-muted dark:text-bodydark">
                    {formatDateTime(createdAt)} · {externalReference}
                  </p>
                  <p className="wrap-anywhere text-muted dark:text-bodydark">{reason}</p>
                </li>
              ),
            )}
          </ul>
          <p className="text-sm">
            Còn hoàn được tối đa {formatVnd(known.left.merchandiseVnd)} tiền hàng và {formatVnd(known.left.shippingVnd)}{' '}
            phí vận chuyển.
          </p>
        </>
      ) : null}
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Ghi nhận khoản đã hoàn</summary>
        <SaleRefundForm
          order={order}
          onRecorded={async () => {
            await Promise.all([load(), onChanged()]);
          }}
        />
      </details>
    </FormPageSection>
  );
};
