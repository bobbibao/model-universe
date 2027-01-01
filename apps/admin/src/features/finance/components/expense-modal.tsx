import { Button, formatIsoDateInTimeZone, formatVnd, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { BASIS_LABELS, type CostType, isAsset } from '../utils/cost';
import { type ExpenseRecord, type PlannedExpenseRecord, planExpense, recordExpense } from '../utils/finance-writes';
import { NO_PAYMENT, paymentBody, paymentError, PaymentFields } from './payment-fields';

export const NOTE_MAX = 1000;
const DOCUMENT_MAX = 200;
const MAX_QUANTITY = 1_000_000;

interface IExpenseModalProps {
  readonly types: readonly CostType[];
  /** Not paid yet: it waits in its own list, and no report counts it. */
  readonly isPlanned?: boolean;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** The quantity as typed, with a comma or a point; `null` when it does not fit the way the cost is counted. */
const quantityOf = (text: string, { basis }: CostType): number | null => {
  if (basis === 'ORDER' || basis === 'ACTUAL') return 1;
  const pattern = basis === 'PARCEL' ? /^\d{1,7}$/ : /^\d{1,7}(?:[.,]\d{1,3})?$/;
  const quantity = pattern.test(text.trim()) ? Number(text.trim().replace(',', '.')) : 0;
  return quantity > 0 && quantity <= MAX_QUANTITY ? quantity : null;
};

/** Writes down what the shop paid or has to pay, with the price and unit of the cost type today. */
export const ExpenseModal = ({ types, isPlanned = false, onClose, onSaved }: IExpenseModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [typeId, setTypeId] = useState('');
  const [day, setDay] = useState(() => formatIsoDateInTimeZone(new Date()));
  const [orderId, setOrderId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCostVnd, setUnitCostVnd] = useState<number | null>(null);
  const [payment, setPayment] = useState(NO_PAYMENT);
  const [documentCode, setDocumentCode] = useState('');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const usable = types.filter(({ isActive }) => isActive);
  const type = usable.find(({ id }) => String(id) === typeId);
  const isCounted = type?.basis === 'QUANTITY' || type?.basis === 'PARCEL';
  const typedQuantity = type ? quantityOf(quantity, type) : null;
  const orderNumber = orderId.trim().replace(/^(?:MU|#)/i, '');
  const errors = {
    type: type ? undefined : 'Chọn loại chi phí.',
    day: day ? undefined : 'Chọn ngày.',
    order: !orderNumber
      ? type?.basis === 'ORDER'
        ? 'Loại này tính theo đơn, cần mã đơn.'
        : undefined
      : /^[1-9]\d{0,9}$/.test(orderNumber)
        ? undefined
        : 'Nhập mã đơn, ví dụ MU123.',
    quantity: !type || typedQuantity !== null ? undefined : 'Nhập số lớn hơn 0, tối đa 3 số lẻ.',
    unitCost: unitCostVnd === null ? 'Nhập đơn giá, có thể là 0.' : undefined,
    payment: isPlanned ? undefined : paymentError(payment),
    note: note.trim() ? undefined : 'Ghi chứng từ hoặc nội dung.',
  };
  const shown: Partial<typeof errors> = isChecked ? errors : {};

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!type || typedQuantity === null || unitCostVnd === null || Object.values(errors).some(Boolean)) return;
    const cost = {
      ...{ costTypeId: type.id, quantity: typedQuantity, unitCostVnd },
      ...{ orderId: orderNumber ? Number(orderNumber) : null, documentCode: documentCode.trim() || null },
      note: note.trim(),
    };
    await write(async () => {
      if (isPlanned) {
        const body: PlannedExpenseRecord = { ...cost, plannedOn: day };
        const { amountVnd } = await planExpense(body, headersFor(body));
        await onSaved();
        notify({ tone: 'success', title: `Đã ghi khoản chờ thanh toán ${formatVnd(amountVnd)}.` });
      } else {
        const body: ExpenseRecord = {
          ...cost,
          ...{ expectedTypeVersion: type.version, incurredOn: day, ...paymentBody(payment) },
        };
        const { amountVnd } = await recordExpense(body, headersFor(body));
        await onSaved();
        notify({ tone: 'success', title: `Đã ghi nhận chi phí ${formatVnd(amountVnd)}.` });
      }
      onClose();
    });
  };
  const title = isPlanned ? 'Ghi khoản chờ thanh toán' : 'Ghi nhận chi phí';

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={title}
      description={
        isPlanned
          ? 'Khoản này chưa vào báo cáo nào. Khi đã trả tiền, bấm Đã trả để đưa vào sổ chi phí.'
          : 'Chỉ ghi khoản cửa hàng thực chịu. Phí giao khách trả và ưu đãi đã nằm trong doanh thu.'
      }
      footer={
        <Button type="submit" form={formId} isLoading={isBusy} disabled={usable.length === 0}>
          {title}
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
        {usable.length === 0 ? <Alert tone="info">Hãy thêm một loại chi phí đang dùng trước.</Alert> : null}
        <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
          <SelectField
            label="Loại chi phí"
            isRequired
            placeholder="Chọn loại chi phí"
            options={usable.map(({ id, name, basis }) => ({
              value: String(id),
              label: `${name} · ${BASIS_LABELS[basis]}`,
            }))}
            value={typeId}
            error={shown.type}
            hint={type && isAsset(type.category) ? 'Tính là tiền ra, không trừ vào lợi nhuận.' : undefined}
            onValueChange={(next) => {
              setTypeId(next);
              setUnitCostVnd(usable.find(({ id }) => String(id) === next)?.unitCostVnd ?? null);
              setQuantity('1');
            }}
          />
          <DateField
            label={isPlanned ? 'Ngày dự kiến trả' : 'Ngày phát sinh'}
            isRequired
            value={day}
            error={shown.day}
            onValueChange={setDay}
          />
          <TextField
            label="Mã đơn hàng"
            hint={type?.basis === 'ORDER' ? undefined : 'Để trống với chi phí chung.'}
            isRequired={type?.basis === 'ORDER'}
            placeholder="MU123"
            autoComplete="off"
            value={orderId}
            error={shown.order}
            onValueChange={setOrderId}
          />
          {isCounted ? (
            <TextField
              label={`Lượng dùng (${type.unit})`}
              isRequired
              inputMode="decimal"
              autoComplete="off"
              value={quantity}
              error={shown.quantity}
              onValueChange={setQuantity}
            />
          ) : null}
          <MoneyField
            label={type ? `Đơn giá mỗi ${type.unit}` : 'Đơn giá'}
            isRequired
            isDisabled={!type}
            valueVnd={unitCostVnd}
            error={shown.unitCost}
            onValueVndChange={setUnitCostVnd}
          />
          {isPlanned ? null : <PaymentFields value={payment} error={shown.payment} onChange={setPayment} />}
          <TextField
            label="Mã hóa đơn, phiếu nhập"
            autoComplete="off"
            maxLength={DOCUMENT_MAX}
            value={documentCode}
            onValueChange={setDocumentCode}
          />
        </div>
        <TextAreaField
          label="Chứng từ hoặc nội dung"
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
