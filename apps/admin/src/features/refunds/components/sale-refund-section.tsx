import { formatDateTime, formatVnd, FormPageSection, Money, Skeleton } from '@mu/ui';
import type { operations } from '@mu/api-client';
import { useCallback, useEffect, useState } from 'react';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import type { Order } from '../../orders/utils/order';
import { SaleRefundForm } from './sale-refund-form';

type SaleRefunds = operations['SaleRefundController_list_v1']['responses'][200]['content']['application/json'];

interface ISaleRefundSectionProps {
  readonly order: Order;
  readonly onRecorded: () => Promise<void>;
}

/** What went back of a delivered order, what still can, and the form to write down more. */
export const SaleRefundSection = ({ order, onRecorded }: ISaleRefundSectionProps) => {
  const [saleRefunds, setSaleRefunds] = useState<SaleRefunds>();
  const [problem, setProblem] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);
  const { id: orderId } = order;

  const load = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const params = { path: { orderId } };
      setSaleRefunds(bodyOf(await shopApi.GET('/api/v1/admin/orders/{orderId}/sale-refunds', { params })));
      setProblem(undefined);
    } catch (error) {
      setProblem(problemMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const left = saleRefunds?.left;
  const canRecord = left !== undefined && left.merchandiseVnd + left.shippingVnd > 0;

  return (
    <FormPageSection title="Hoàn tiền sau khi giao">
      {!saleRefunds && !problem ? <Skeleton className="h-16 rounded-control" /> : null}
      {problem ? (
        <LoadProblem isLoading={isLoading} onRetry={() => void load()}>
          {problem}
        </LoadProblem>
      ) : null}
      {saleRefunds && saleRefunds.refunds.length > 0 ? (
        <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
          {saleRefunds.refunds.map(({ id, merchandiseVnd, shippingVnd, externalReference, reason, createdAt }) => (
            <li key={id} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
              <p className="font-medium">
                Tiền hàng <Money amountVnd={merchandiseVnd} size="sm" />
                {shippingVnd > 0 ? ` · phí vận chuyển ${formatVnd(shippingVnd)}` : null}
              </p>
              <p className="wrap-anywhere text-muted dark:text-bodydark">
                {formatDateTime(createdAt)} · {externalReference}
              </p>
              <p className="wrap-anywhere text-muted dark:text-bodydark">{reason}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {left ? (
        <p className="text-sm">
          {canRecord
            ? `Còn có thể hoàn: tiền hàng ${formatVnd(left.merchandiseVnd)}, phí vận chuyển ${formatVnd(left.shippingVnd)}.`
            : 'Không còn khoản nào có thể hoàn.'}
        </p>
      ) : null}
      {canRecord ? (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Ghi nhận khoản đã hoàn</summary>
          <SaleRefundForm
            order={order}
            onRecorded={async () => {
              await Promise.all([load(), onRecorded()]);
            }}
          />
        </details>
      ) : null}
    </FormPageSection>
  );
};
