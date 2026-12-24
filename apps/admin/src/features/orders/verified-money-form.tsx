import { Button } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Alert } from '../../components/alert';
import { ConfirmField, MoneyField, TextAreaField, TextField } from '../../components/fields';
import type { MoneyRecord } from './order-writes';

const REFERENCE = /^[A-Za-z0-9:_.-]{8,128}$/;
export const REFERENCE_HINT = '8 đến 128 chữ, số hoặc các dấu : _ . -';
const REFERENCE_MAX = 128;
const REASON_MAX = 1000;

export const referenceError = (reference: string): string | undefined =>
  REFERENCE.test(reference.trim()) ? undefined : `Mã cần ${REFERENCE_HINT}`;

interface IVerifiedMoneyFormProps {
  readonly amountVnd: number;
  readonly amountHint?: ReactNode;
  /** Where the whole amount has to be the one shown. */
  readonly isAmountFixed?: boolean;
  readonly referenceLabel: string;
  readonly submitLabel: string;
  readonly isBusy: boolean;
  readonly problem: string | undefined;
  readonly onSubmit: (record: MoneyRecord) => void;
}

/** Money somebody saw on the bank statement or in the till, never what a customer says they sent. */
export const VerifiedMoneyForm = ({
  amountVnd: suggestedVnd,
  amountHint,
  isAmountFixed = false,
  referenceLabel,
  submitLabel,
  isBusy,
  problem,
  onSubmit,
}: IVerifiedMoneyFormProps) => {
  const [amountVnd, setAmountVnd] = useState<number | null>(suggestedVnd);
  const [externalReference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    amount: amountVnd !== null && amountVnd > 0 ? undefined : 'Nhập số tiền thực nhận.',
    reference: referenceError(externalReference),
    reason: reason.trim() ? undefined : 'Ghi thông tin đã đối chiếu.',
  };
  const shown = isChecked ? errors : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (amountVnd === null || !isVerified || Object.values(errors).some(Boolean)) return;
        onSubmit({
          amountVnd,
          externalReference: externalReference.trim(),
          reason: reason.trim(),
          moneyVerified: true,
        });
      }}
    >
      <MoneyField
        label="Số tiền thực nhận"
        hint={amountHint}
        isRequired
        isDisabled={isAmountFixed}
        valueVnd={amountVnd}
        error={shown?.amount}
        onValueVndChange={setAmountVnd}
      />
      <TextField
        label={referenceLabel}
        hint={REFERENCE_HINT}
        isRequired
        autoComplete="off"
        maxLength={REFERENCE_MAX}
        value={externalReference}
        error={shown?.reference}
        onValueChange={setReference}
      />
      <TextAreaField
        label="Thông tin đối chiếu"
        isRequired
        rows={2}
        maxLength={REASON_MAX}
        value={reason}
        error={shown?.reason}
        onValueChange={setReason}
      />
      <ConfirmField
        label="Tôi đã kiểm tra cửa hàng thực nhận đúng số tiền này."
        isChecked={isVerified}
        hasError={isChecked && !isVerified}
        onChange={setIsVerified}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        {submitLabel}
      </Button>
    </form>
  );
};
