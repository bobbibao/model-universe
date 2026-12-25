import { Button, formatDateTime, formatVnd, FormPageSection, Money, useToast } from '@mu/ui';
import { useRef } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import { awaitsUpfront, type Order, orderCode } from '../utils/order';
import { askPaymentProvider, type MoneyRecord, recordCollection, recordPrepayment } from '../utils/order-writes';
import { VerifiedMoneyForm } from './verified-money-form';

const TRANSFER_LABELS: Readonly<Record<Order['transfers'][number]['kind'], string>> = {
  receipt: 'Đã nhận khoản trả trước',
  topup: 'Đã nhận khoản trả thêm',
  collection: 'Đã thu phần còn lại',
  refund: 'Đã hoàn cho khách',
};

/** What of the money staff can write down now; `null` when nothing is open. */
const openRecordOf = (order: Order): 'receipt' | 'topup' | 'collection' | null => {
  if (order.status === 'DELIVERED')
    return order.paymentStatus === 'PENDING' && order.requiresCollectionConfirmation ? 'collection' : null;
  if (order.status !== 'PROCESSING' || !order.paymentPlan) return null;
  if (order.prepaidVnd === 0) return 'receipt';
  return order.outstandingVnd > 0 ? 'topup' : null;
};

const FORMS = {
  receipt: { title: 'Ghi nhận khoản trả trước', submit: 'Xác nhận đã nhận chuyển khoản' },
  topup: { title: 'Ghi nhận khoản trả thêm', submit: 'Ghi nhận khoản trả thêm' },
  collection: { title: 'Xác nhận tiền còn lại đã thu', submit: 'Xác nhận đã thu tiền' },
} as const;

interface IMoneySectionProps {
  readonly order: Order;
  readonly canRecord: boolean;
  readonly onChanged: () => Promise<void>;
}

/** What is paid, what is still to come, and the forms for money that arrived outside the QR payment. */
export const MoneySection = ({ order, canRecord, onChanged }: IMoneySectionProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const asking = useWrite();
  const section = useRef<HTMLElement>(null);
  const { outstandingVnd } = order;
  const open = canRecord ? openRecordOf(order) : null;
  const isUpfrontMissing = awaitsUpfront(order);
  const facts = [
    {
      label: 'Hình thức',
      value: order.paymentPlan === 'full' ? 'Trả trước toàn bộ' : 'Đặt cọc, phần còn lại khi nhận',
    },
    { label: 'Cần trả trước', value: <Money amountVnd={order.upfrontDueVnd} size="sm" /> },
    { label: 'Đã nhận', value: <Money amountVnd={order.prepaidVnd} size="sm" /> },
    { label: 'Còn phải thu', value: <Money amountVnd={outstandingVnd} size="sm" /> },
    { label: 'Nội dung chuyển khoản', value: orderCode(order.id) },
  ];

  const record = async (money: MoneyRecord): Promise<void> => {
    if (open === null) return;
    await write(async () => {
      const headers = headersFor({ open, ...money });
      if (open === 'collection') await recordCollection(order.id, money, headers);
      else await recordPrepayment(order.id, { ...money, kind: open }, headers);
      await onChanged();
      focusWhenLost(section);
      notify({ tone: 'success', title: 'Đã ghi nhận khoản tiền.' });
    });
  };

  const askProvider = async (): Promise<void> => {
    await asking.write(async () => {
      const { prepaidVnd } = await askPaymentProvider(order.id);
      await onChanged();
      notify(
        prepaidVnd > order.prepaidVnd
          ? { tone: 'success', title: `payOS báo đã nhận ${formatVnd(prepaidVnd)}.` }
          : { tone: 'info', title: 'payOS chưa ghi nhận khoản tiền mới.' },
      );
    });
  };

  return (
    <FormPageSection
      ref={section}
      title="Thanh toán"
      actions={
        canRecord && isUpfrontMissing ? (
          <Button size="sm" variant="secondary" isLoading={asking.isBusy} onClick={() => void askProvider()}>
            Kiểm tra payOS
          </Button>
        ) : undefined
      }
    >
      {order.paymentPlan ? (
        <dl className="space-y-2 text-sm">
          {facts.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {asking.problem ? <Alert>{asking.problem}</Alert> : null}
      {isUpfrontMissing ? <p className="text-sm">Chưa giao được: đang chờ khách chuyển khoản trước.</p> : null}
      {order.transfers.length > 0 ? (
        <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
          {order.transfers.map(({ id, kind, amountVnd, externalReference, createdAt, reason }) => (
            <li key={id} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
              <p className="font-medium">
                {TRANSFER_LABELS[kind]} · <Money amountVnd={amountVnd} size="sm" />
              </p>
              <p className="wrap-anywhere text-muted dark:text-bodydark">
                {formatDateTime(createdAt)} · {externalReference}
              </p>
              <p className="wrap-anywhere text-muted dark:text-bodydark">{reason}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <details className="text-sm" open={open === 'collection'}>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">{FORMS[open].title}</summary>
          <div className="pt-2">
            <VerifiedMoneyForm
              key={`${open} ${order.prepaidVnd}`}
              amountVnd={open === 'receipt' ? order.upfrontDueVnd : outstandingVnd}
              amountHint={
                open === 'receipt'
                  ? `Từ ${formatVnd(order.upfrontDueVnd)} đến ${formatVnd(order.totalVnd)}.`
                  : open === 'topup'
                    ? `Tối đa ${formatVnd(outstandingVnd)}.`
                    : 'Đơn đã giao chưa có nghĩa là tiền đã về cửa hàng.'
              }
              isAmountFixed={open === 'collection'}
              referenceLabel={open === 'collection' ? 'Mã phiếu thu hoặc đối soát' : 'Mã giao dịch ngân hàng'}
              submitLabel={FORMS[open].submit}
              isBusy={isBusy}
              problem={problem}
              onSubmit={(money) => void record(money)}
            />
          </div>
        </details>
      ) : null}
    </FormPageSection>
  );
};
