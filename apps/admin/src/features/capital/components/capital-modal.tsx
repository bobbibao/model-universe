import { Button, formatIsoDateInTimeZone, formatVnd, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { optionsOf, PAYMENT_LABELS, type PaymentMethod } from '../../finance/utils/cost';
import { type CapitalKind, KIND_LABELS } from '../utils/capital';
import { type CapitalRecord, recordCapital } from '../utils/capital-writes';
import { NOTE_MAX } from './reason-form';

const NAME_MAX = 100;
const HINTS: Readonly<Record<CapitalKind, string>> = {
  OPENING: 'Tất cả vốn đã góp trước khi dùng sổ này, không gồm giá trị hàng tồn. Chỉ nhập một lần.',
  ADD: 'Tiền bạn đưa thêm vào cửa hàng. Khoản này không tính là doanh thu.',
  WITHDRAW: 'Lấy lại vốn đã góp. Rút lợi nhuận thì ghi ở tuần đã chia.',
};

interface ICapitalModalProps {
  /** Whose money it usually is. */
  readonly ownerName: string;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** Writes down capital the owner puts in or takes back. */
export const CapitalModal = ({ ownerName, onClose, onSaved }: ICapitalModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [kind, setKind] = useState<CapitalKind>('ADD');
  const [contributor, setContributor] = useState(ownerName);
  const [amountVnd, setAmountVnd] = useState<number | null>(null);
  const [day, setDay] = useState(() => formatIsoDateInTimeZone(new Date()));
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    contributor: contributor.trim() ? undefined : 'Ghi người góp hoặc rút.',
    amount: amountVnd ? undefined : 'Nhập số tiền lớn hơn 0.',
    day: day ? undefined : 'Chọn ngày.',
    note: note.trim() ? undefined : 'Ghi nội dung hoặc chứng từ.',
  };
  const shown: Partial<typeof errors> = isChecked ? errors : {};

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!amountVnd || Object.values(errors).some(Boolean)) return;
    const body: CapitalRecord = {
      ...{ kind, contributor: contributor.trim(), amountVnd, effectiveOn: day, paymentMethod: method },
      note: note.trim(),
    };
    await write(async () => {
      await recordCapital(body, headersFor(body));
      await onSaved();
      notify({ tone: 'success', title: `Đã ghi ${KIND_LABELS[kind].toLowerCase()} ${formatVnd(amountVnd)}.` });
      onClose();
    });
  };

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title="Ghi vốn góp"
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Xác nhận vào sổ
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <SelectField
          label="Loại"
          isRequired
          hint={HINTS[kind]}
          options={optionsOf(KIND_LABELS)}
          value={kind}
          onValueChange={(next) => {
            setKind(next || 'ADD');
          }}
        />
        <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
          <MoneyField
            label="Số tiền"
            isRequired
            valueVnd={amountVnd}
            error={shown.amount}
            onValueVndChange={setAmountVnd}
          />
          <DateField label="Ngày tiền vào hoặc ra" isRequired value={day} error={shown.day} onValueChange={setDay} />
          <TextField
            label="Người góp hoặc rút"
            isRequired
            autoComplete="off"
            maxLength={NAME_MAX}
            value={contributor}
            error={shown.contributor}
            onValueChange={setContributor}
          />
          <SelectField
            label="Cách chuyển tiền"
            isRequired
            options={optionsOf(PAYMENT_LABELS)}
            value={method}
            onValueChange={(next) => {
              setMethod(next || 'OTHER');
            }}
          />
        </div>
        <TextAreaField
          label="Nội dung hoặc chứng từ"
          isRequired
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          error={shown.note}
          onValueChange={setNote}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
