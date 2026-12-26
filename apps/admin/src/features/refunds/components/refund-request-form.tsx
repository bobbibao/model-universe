import { BANKS } from '@mu/domain';
import { Button, formatVnd, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { type IRefundRecord, requestRefund } from '../utils/refund';

const ACCOUNT_NUMBER = /^\d{4,34}$/;
const HOLDER_MAX = 150;
const REASON_MAX = 1000;
const BANK_OPTIONS = BANKS.map(({ bin, name }) => ({ value: bin, label: name }));

interface IRefundRequestFormProps {
  readonly record: IRefundRecord;
  readonly amountVnd: number;
  readonly onRequested: () => Promise<void>;
}

/** Asks for a refund to an account the customer named; somebody else approves it. */
export const RefundRequestForm = ({ record, amountVnd: owedVnd, onRequested }: IRefundRequestFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [amountVnd, setAmountVnd] = useState<number | null>(owedVnd);
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState('');
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  // People type an account number in groups.
  const digits = number.replaceAll(/[\s.-]/g, '');
  const errors = {
    amount: amountVnd !== null && amountVnd > 0 ? undefined : 'Nhập số tiền.',
    bank: bank ? undefined : 'Chọn ngân hàng.',
    number: ACCOUNT_NUMBER.test(digits) ? undefined : 'Số tài khoản gồm 4 đến 34 chữ số.',
    holder: holder.trim() ? undefined : 'Nhập tên chủ tài khoản.',
    reason: reason.trim() ? undefined : 'Ghi lý do hoàn tiền.',
  };
  const shown = isChecked ? errors : undefined;

  const send = async (): Promise<void> => {
    setIsChecked(true);
    if (amountVnd === null || Object.values(errors).some(Boolean)) return;
    await write(async () => {
      const body = { amountVnd, reason: reason.trim(), account: { bank, number: digits, holder: holder.trim() } };
      await requestRefund(record, body, headersFor({ record, ...body }));
      await onRequested();
      notify({ tone: 'success', title: 'Đã lập yêu cầu hoàn tiền, chờ người khác duyệt.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <MoneyField
        label="Số tiền hoàn"
        hint={
          record.kind === 'order' ? 'Phải đúng bằng khoản cửa hàng còn phải hoàn.' : `Tối đa ${formatVnd(owedVnd)}.`
        }
        isRequired
        valueVnd={amountVnd}
        error={shown?.amount}
        onValueVndChange={setAmountVnd}
      />
      <SelectField
        label="Ngân hàng nhận"
        isRequired
        placeholder="Chọn ngân hàng"
        options={BANK_OPTIONS}
        value={bank}
        error={shown?.bank}
        onValueChange={setBank}
      />
      <TextField
        label="Số tài khoản"
        isRequired
        inputMode="numeric"
        autoComplete="off"
        value={number}
        error={shown?.number}
        onValueChange={setNumber}
      />
      <TextField
        label="Tên chủ tài khoản"
        isRequired
        autoComplete="off"
        maxLength={HOLDER_MAX}
        value={holder}
        error={shown?.holder}
        onValueChange={setHolder}
      />
      <TextAreaField
        label="Lý do và thông tin đối chiếu"
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={shown?.reason}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Lập yêu cầu hoàn tiền
      </Button>
    </form>
  );
};
