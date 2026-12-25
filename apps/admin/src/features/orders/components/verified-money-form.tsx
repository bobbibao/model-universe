import { Button } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import type { MoneyRecord } from '../utils/order-writes';

const REFERENCE = /^[A-Za-z0-9:_.-]{8,128}$/;
export const REFERENCE_HINT = '8 đến 128 chữ, số hoặc các dấu : _ . -';
const REFERENCE_MAX = 128;
const REASON_MAX = 1000;
const EVIDENCE_MIN = 8;
const EVIDENCE_MAX = 255;

export const referenceError = (reference: string): string | undefined =>
  REFERENCE.test(reference.trim()) ? undefined : `Mã cần ${REFERENCE_HINT}`;

const evidenceError = (label: string | undefined, evidence: string): string | undefined =>
  label !== undefined && evidence.trim().length < EVIDENCE_MIN ? `Ghi ít nhất ${EVIDENCE_MIN} ký tự.` : undefined;

interface IVerifiedMoneyFormProps {
  readonly amountVnd: number;
  readonly amountHint?: ReactNode;
  /** Where the whole amount has to be the one shown. */
  readonly isAmountFixed?: boolean;
  readonly amountLabel?: string;
  readonly referenceLabel: string;
  /** Asked for where the server keeps the line of the bank statement too. */
  readonly evidenceLabel?: string;
  readonly confirmLabel?: string;
  readonly submitLabel: string;
  readonly isBusy: boolean;
  readonly problem: string | undefined;
  readonly onSubmit: (record: MoneyRecord, evidence: string) => void;
}

/** Money somebody saw on the bank statement or in the till, never what a customer says they sent. */
export const VerifiedMoneyForm = ({
  amountVnd: suggestedVnd,
  amountHint,
  isAmountFixed = false,
  amountLabel = 'Số tiền thực nhận',
  referenceLabel,
  evidenceLabel,
  confirmLabel = 'Tôi đã kiểm tra cửa hàng thực nhận đúng số tiền này.',
  submitLabel,
  isBusy,
  problem,
  onSubmit,
}: IVerifiedMoneyFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [amountVnd, setAmountVnd] = useState<number | null>(suggestedVnd);
  const [externalReference, setReference] = useState('');
  const [evidence, setEvidence] = useState('');
  const [reason, setReason] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    amount: amountVnd !== null && amountVnd > 0 ? undefined : 'Nhập số tiền thực nhận.',
    reference: referenceError(externalReference),
    evidence: evidenceError(evidenceLabel, evidence),
    reason: reason.trim() ? undefined : 'Ghi thông tin đã đối chiếu.',
  };
  const shown = isChecked ? errors : undefined;

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (amountVnd === null || !isVerified || Object.values(errors).some(Boolean)) {
          focusFirstError(form);
          return;
        }
        onSubmit(
          { amountVnd, externalReference: externalReference.trim(), reason: reason.trim(), moneyVerified: true },
          evidence.trim(),
        );
      }}
    >
      <MoneyField
        label={amountLabel}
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
      {evidenceLabel ? (
        <TextField
          label={evidenceLabel}
          hint={`Từ ${EVIDENCE_MIN} ký tự, ví dụ ngày và số dòng trên sao kê`}
          isRequired
          autoComplete="off"
          maxLength={EVIDENCE_MAX}
          value={evidence}
          error={shown?.evidence}
          onValueChange={setEvidence}
        />
      ) : null}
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
        label={confirmLabel}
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
