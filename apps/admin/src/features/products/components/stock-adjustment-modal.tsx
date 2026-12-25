import { Button, Modal, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useWrite } from '../../../hooks/use-write';
import { ADJUSTMENT_REASON_LABELS, type AdjustmentReason, adjustStock } from '../utils/stock-adjustment';

const MAX_NOTE_LENGTH = 500;
const WHOLE_NUMBER = /^-?\d{1,6}$/;

const MODES = [
  { value: 'set', label: 'Đặt thành số đếm được' },
  { value: 'add', label: 'Cộng thêm (số âm để trừ)' },
] as const;

const REASONS: readonly AdjustmentReason[] = [
  'count',
  'damaged',
  'lost',
  'found',
  'display_or_gift',
  'entry_error',
  'other',
];
const REASON_OPTIONS = REASONS.map((value) => ({ value, label: ADJUSTMENT_REASON_LABELS[value] }));

interface IStockedProduct {
  readonly id: number;
  readonly sku: string;
  readonly stock: number;
}

interface IStockAdjustmentModalProps {
  readonly products: readonly IStockedProduct[];
  readonly onClose: () => void;
  readonly onAdjusted: () => Promise<void>;
}

/** Corrects the stock without a receipt or an order: after a count, for damage, for goods found again. */
export const StockAdjustmentModal = ({ products, onClose, onAdjusted }: IStockAdjustmentModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [mode, setMode] = useState<'set' | 'add'>('set');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState<AdjustmentReason | ''>('');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const isNumber = WHOLE_NUMBER.test(value.trim()) && (mode === 'add' || Number(value) >= 0);
  const errors = {
    value: isNumber ? undefined : 'Nhập một số nguyên.',
    reason: reason ? undefined : 'Chọn lý do.',
    note: reason === 'other' && !note.trim() ? 'Ghi rõ lý do.' : undefined,
  };
  const shownErrors = isChecked ? errors : undefined;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!reason || errors.value || errors.note) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      const request = {
        items: products.map(({ id, stock }) => ({ productId: id, expectedStock: stock })),
        correction: { mode, value: Number(value) },
        reason,
        note: note.trim() || null,
      };
      const { adjusted, skippedCount } = await adjustStock(request, headersFor(request));
      await onAdjusted();
      const skipped = skippedCount > 0 ? ` ${skippedCount} sản phẩm đã đúng số nên giữ nguyên.` : '';
      notify({ tone: 'success', title: `Đã điều chỉnh tồn kho ${adjusted.length} sản phẩm.${skipped}` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title="Điều chỉnh tồn kho"
      description="Số sẵn bán, không tính hàng đã nằm trong đơn hoặc đang được giữ."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu điều chỉnh
        </Button>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <ul className="max-h-40 overflow-y-auto rounded-control bg-fill px-4 py-2 text-sm dark:bg-boxdark-2">
          {products.map(({ id, sku, stock }) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1">
              <span className="min-w-0 wrap-anywhere">{sku}</span>
              <span className="shrink-0 tabular-nums">Tồn hiện tại: {stock}</span>
            </li>
          ))}
        </ul>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Cách điều chỉnh"
            options={MODES}
            value={mode}
            onValueChange={(next) => {
              setMode(next || 'set');
            }}
          />
          <TextField
            label={mode === 'set' ? 'Số lượng thực tế' : 'Số lượng cộng thêm'}
            isRequired
            type="number"
            step={1}
            value={value}
            error={shownErrors?.value}
            onValueChange={setValue}
          />
        </div>
        <SelectField
          label="Lý do"
          isRequired
          placeholder="Chọn lý do"
          options={REASON_OPTIONS}
          value={reason}
          error={shownErrors?.reason}
          onValueChange={setReason}
        />
        <TextAreaField
          label="Ghi chú"
          isRequired={reason === 'other'}
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={note}
          error={shownErrors?.note}
          onValueChange={setNote}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
