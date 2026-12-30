import { SelectField, TextField } from '../../../components/forms/fields';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';
import { optionsOf, PAYMENT_LABELS, type PaymentMethod } from '../utils/cost';

const REFERENCE_MAX = 128;

export interface IPaymentDraft {
  readonly method: PaymentMethod | '';
  readonly reference: string;
}
export const NO_PAYMENT: IPaymentDraft = { method: '', reference: '' };

export const paymentError = ({ method, reference }: IPaymentDraft): string | undefined =>
  method === 'BANK_TRANSFER' && reference.trim() ? referenceError(reference) : undefined;

/** As the server takes it: only a transfer has a reference. */
export const paymentBody = ({ method, reference }: IPaymentDraft) => ({
  paymentMethod: method || null,
  bankReference: (method === 'BANK_TRANSFER' && reference.trim()) || null,
});

interface IPaymentFieldsProps {
  readonly value: IPaymentDraft;
  readonly error?: string | undefined;
  readonly onChange: (value: IPaymentDraft) => void;
}

/** How money left the shop, with the reference that keeps a transfer from being booked twice. */
export const PaymentFields = ({ value, error, onChange }: IPaymentFieldsProps) => (
  <>
    <SelectField
      label="Cách trả tiền"
      emptyLabel="Không ghi"
      options={optionsOf(PAYMENT_LABELS)}
      value={value.method}
      onValueChange={(method) => {
        onChange({ ...value, method });
      }}
    />
    {value.method === 'BANK_TRANSFER' ? (
      <TextField
        label="Mã giao dịch ngân hàng"
        hint={`${REFERENCE_HINT}. Mỗi lần chuyển tiền chỉ vào sổ một lần.`}
        autoComplete="off"
        maxLength={REFERENCE_MAX}
        value={value.reference}
        error={error}
        onValueChange={(reference) => {
          onChange({ ...value, reference });
        }}
      />
    ) : null}
  </>
);
