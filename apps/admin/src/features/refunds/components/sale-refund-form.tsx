import { Button, formatVnd, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { Order } from '../../orders/utils/order';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';

const REASON_MAX = 1000;

interface ISaleRefundFormProps {
  readonly order: Order;
  readonly onRecorded: () => Promise<void>;
}

/** Writes down money that already went back for a delivered order; it pays nothing. */
export const SaleRefundForm = ({ order, onRecorded }: ISaleRefundFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [merchandiseVnd, setMerchandiseVnd] = useState<number | null>(null);
  const [shippingVnd, setShippingVnd] = useState<number | null>(null);
  /** The server asks for a split when one of the goods came from a pawn. */
  const [isSplit, setIsSplit] = useState(false);
  const [lineVnd, setLineVnd] = useState<Readonly<Record<number, number | null>>>({});
  const [externalReference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    amount: (merchandiseVnd ?? 0) + (shippingVnd ?? 0) > 0 ? undefined : 'Nhập số tiền đã hoàn.',
    reference: referenceError(externalReference),
    reason: reason.trim() ? undefined : 'Ghi lý do hoàn tiền.',
  };
  const shown = isChecked ? errors : undefined;

  const record = async (): Promise<void> => {
    setIsChecked(true);
    if (!isVerified || Object.values(errors).some(Boolean)) return;
    const result = await write(async () => {
      const lineRefunds = isSplit
        ? order.items.map(({ id }) => ({ orderItemId: id, merchandiseVnd: lineVnd[id] ?? 0 }))
        : null;
      const body = {
        merchandiseVnd: merchandiseVnd ?? 0,
        shippingVnd: shippingVnd ?? 0,
        externalReference: externalReference.trim(),
        reason: reason.trim(),
        isMoneyVerified: true,
        lineRefunds,
      } as const;
      const params = { path: { orderId: order.id } };
      const saved = bodyOf(await shopApi.POST('/api/v1/admin/orders/{orderId}/sale-refunds', { params, body }));
      await onRecorded();
      // An empty form, so that the same money is not written down twice.
      setMerchandiseVnd(null);
      setShippingVnd(null);
      setLineVnd({});
      setReference('');
      setReason('');
      setIsVerified(false);
      setIsChecked(false);
      const recordedVnd = saved.merchandiseVnd + saved.shippingVnd;
      notify({ tone: 'success', title: `Đã ghi nhận hoàn ${formatVnd(recordedVnd)}.` });
    });
    if (result.reason === 'REFUND_NOT_ALLOCATED') setIsSplit(true);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void record();
      }}
    >
      <p>Chỉ ghi sổ khoản tiền đã chuyển cho khách. Biểu mẫu này không chuyển tiền.</p>
      <MoneyField
        label="Tiền hàng đã hoàn"
        valueVnd={merchandiseVnd}
        error={shown?.amount}
        onValueVndChange={setMerchandiseVnd}
      />
      {isSplit
        ? order.items.map(({ id, productName }) => (
            <MoneyField
              key={id}
              label={`Trong đó: ${productName}`}
              valueVnd={lineVnd[id] ?? null}
              onValueVndChange={(amountVnd) => {
                setLineVnd({ ...lineVnd, [id]: amountVnd });
              }}
            />
          ))
        : null}
      <MoneyField label="Phí vận chuyển đã hoàn" valueVnd={shippingVnd} onValueVndChange={setShippingVnd} />
      <TextField
        label="Mã giao dịch ngân hàng"
        hint={REFERENCE_HINT}
        isRequired
        autoComplete="off"
        value={externalReference}
        error={shown?.reference}
        onValueChange={setReference}
      />
      <TextAreaField
        label="Lý do"
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={shown?.reason}
        onValueChange={setReason}
      />
      <ConfirmField
        label="Tôi đã kiểm tra khoản này đã rời tài khoản cửa hàng."
        isChecked={isVerified}
        hasError={isChecked && !isVerified}
        onChange={setIsVerified}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Ghi nhận khoản đã hoàn
      </Button>
    </form>
  );
};
