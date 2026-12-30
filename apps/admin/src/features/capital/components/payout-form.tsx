import { Button, formatIsoDateInTimeZone, formatVnd, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateField, MoneyField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { optionsOf, PAYMENT_LABELS, type PaymentMethod } from '../../finance/utils/cost';
import type { Allocation } from '../utils/capital';
import { type PayoutRecord, payProfit } from '../utils/capital-writes';
import { NOTE_MAX } from './reason-form';

interface IPayoutFormProps {
  readonly allocation: Allocation;
  readonly onSaved: () => Promise<void>;
}

/** Records that the owner took money of their part. Nothing is transferred by it. */
export const PayoutForm = ({ allocation: { id, pendingVnd }, onSaved }: IPayoutFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [amountVnd, setAmountVnd] = useState<number | null>(pendingVnd);
  const [fundBalanceVnd, setFundBalanceVnd] = useState<number | null>(null);
  const [paidOn, setPaidOn] = useState(() => formatIsoDateInTimeZone(new Date()));
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    amount: !amountVnd
      ? 'Nhập số tiền lớn hơn 0.'
      : amountVnd > pendingVnd
        ? `Tối đa ${formatVnd(pendingVnd)}.`
        : undefined,
    fund:
      fundBalanceVnd === null
        ? 'Nhập số tiền cửa hàng đang có.'
        : fundBalanceVnd < (amountVnd ?? 0)
          ? 'Tiền hiện có không đủ để rút khoản này.'
          : undefined,
    day: paidOn ? undefined : 'Chọn ngày.',
    note: note.trim() ? undefined : 'Ghi nội dung.',
  };
  const shown: Partial<typeof errors> = isChecked ? errors : {};

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!amountVnd || fundBalanceVnd === null || Object.values(errors).some(Boolean)) return;
    const body: PayoutRecord = { amountVnd, fundBalanceVnd, paidOn, paymentMethod: method, note: note.trim() };
    const { isDone } = await write(async () => {
      await payProfit(id, body, headersFor(body));
      await onSaved();
    });
    if (isDone) notify({ tone: 'success', title: `Đã ghi rút lợi nhuận ${formatVnd(amountVnd)}.` });
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <MoneyField
          label="Số tiền rút"
          isRequired
          valueVnd={amountVnd}
          error={shown.amount}
          onValueVndChange={setAmountVnd}
        />
        <MoneyField
          label="Tiền cửa hàng đang có"
          isRequired
          hint={
            fundBalanceVnd !== null && amountVnd && fundBalanceVnd >= amountVnd
              ? `Còn lại ${formatVnd(fundBalanceVnd - amountVnd)} sau khi rút.`
              : 'Tiền mặt và tiền trong tài khoản bạn vừa kiểm tra.'
          }
          valueVnd={fundBalanceVnd}
          error={shown.fund}
          onValueVndChange={setFundBalanceVnd}
        />
        <DateField label="Ngày rút" isRequired value={paidOn} error={shown.day} onValueChange={setPaidOn} />
        <SelectField
          label="Cách nhận tiền"
          isRequired
          options={optionsOf(PAYMENT_LABELS)}
          value={method}
          onValueChange={(next) => {
            setMethod(next || 'OTHER');
          }}
        />
      </div>
      <TextAreaField
        label="Nội dung"
        isRequired
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={shown.note}
        onValueChange={setNote}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Ghi đã rút lợi nhuận
      </Button>
    </form>
  );
};
