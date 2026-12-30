import { Button, Modal, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { STOCK_SOURCES, type StockSource } from '../../stock/utils/stock-source';
import { optionsOf, type Part } from '../utils/part';
import {
  COUNT_REASONS,
  countPart,
  type CountRequest,
  ISSUE_REASONS,
  issuePart,
  type IssueRequest,
  receivePart,
} from '../utils/part-stock';

export type StockWork = 'receive' | 'issue' | 'count';

const TEXTS = {
  receive: { title: 'Nhập kho', quantity: 'Số lượng nhập', action: 'Nhập kho', done: 'Đã nhập kho.' },
  issue: { title: 'Xuất kho không qua đơn', quantity: 'Số lượng xuất', action: 'Xuất kho', done: 'Đã xuất kho.' },
  count: { title: 'Kiểm kho', quantity: 'Số đếm được', action: 'Lưu số tồn', done: 'Đã sửa số tồn.' },
} as const;
const SOURCE_OPTIONS = optionsOf(STOCK_SOURCES);
const ISSUE_OPTIONS = optionsOf(ISSUE_REASONS);
const COUNT_OPTIONS = optionsOf(COUNT_REASONS);
const MIN_EXPLANATION = 5;
const MAX_STOCK = 100_000;

interface IStockModalProps {
  readonly work: StockWork;
  readonly part: Pick<Part, 'id' | 'sku' | 'source' | 'warehouseLocation' | 'stock'>;
  readonly onClose: () => void;
  readonly onDone: () => Promise<void>;
}

export const StockModal = ({ work, part, onClose, onDone }: IStockModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [amount, setAmount] = useState('');
  const [unitCostVnd, setUnitCostVnd] = useState<number | null>(null);
  const [source, setSource] = useState<StockSource>(part.source);
  const [location, setLocation] = useState(part.warehouseLocation ?? '');
  const [issueReason, setIssueReason] = useState<IssueRequest['reason'] | ''>('');
  const [countReason, setCountReason] = useState<CountRequest['reason'] | ''>('count');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const { available } = part.stock;
  const { title, quantity: amountLabel, action, done } = TEXTS[work];
  const parsed = /^\d{1,6}$/.test(amount.trim()) ? Number(amount.trim()) : undefined;
  const reason = work === 'issue' ? issueReason : work === 'count' ? countReason : 'none';
  const amountError = (): string | undefined => {
    if (parsed === undefined || parsed > MAX_STOCK) return 'Nhập một số nguyên.';
    if (work === 'count') return parsed === available ? 'Số này đang đúng với sổ.' : undefined;
    if (parsed === 0) return 'Nhập số từ 1 trở lên.';
    return work === 'issue' && parsed > available ? `Chỉ còn ${available} món sẵn bán.` : undefined;
  };
  const errors = {
    amount: amountError(),
    reason: reason ? undefined : 'Chọn lý do.',
    note: reason === 'other' && note.trim().length < MIN_EXPLANATION ? 'Ghi rõ lý do (ít nhất 5 ký tự).' : undefined,
  };
  const shown = isChecked ? errors : undefined;

  const send = async (value: number): Promise<void> => {
    const text = note.trim() || null;
    if (work === 'receive') {
      const body = { quantity: value, unitCostVnd, source, location: location.trim() || null, note: text };
      await receivePart(part.id, body, headersFor(body));
    } else if (work === 'issue' && issueReason) {
      const body = { quantity: value, expectedStock: available, reason: issueReason, note: text };
      await issuePart(part.id, body, headersFor(body));
    } else if (countReason) {
      const body = { stock: value, expectedStock: available, reason: countReason, note: text };
      await countPart(part.id, body, headersFor(body));
    }
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (parsed === undefined || Object.values(errors).some(Boolean)) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      await send(parsed);
      await onDone();
      notify({ tone: 'success', title: done });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={title}
      description={`${part.sku} · Sẵn bán ${available}, không tính ${part.stock.held} món đang nằm trong đơn.`}
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          {action}
        </Button>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          label={amountLabel}
          isRequired
          autoFocus
          inputMode="numeric"
          value={amount}
          error={shown?.amount}
          onValueChange={setAmount}
        />
        {work === 'receive' ? (
          <>
            <MoneyField
              label="Giá vốn một món"
              hint="Để trống nếu chưa rõ."
              valueVnd={unitCostVnd}
              onValueVndChange={setUnitCostVnd}
            />
            <SelectField
              label="Nguồn hàng"
              options={SOURCE_OPTIONS}
              value={source}
              onValueChange={(next) => {
                setSource(next || 'purchase');
              }}
            />
            <TextField label="Vị trí trong kho" maxLength={120} value={location} onValueChange={setLocation} />
          </>
        ) : null}
        {work === 'issue' ? (
          <SelectField
            label="Lý do"
            isRequired
            placeholder="Chọn lý do"
            options={ISSUE_OPTIONS}
            value={issueReason}
            error={shown?.reason}
            onValueChange={setIssueReason}
          />
        ) : null}
        {work === 'count' ? (
          <SelectField
            label="Lý do"
            isRequired
            placeholder="Chọn lý do"
            options={COUNT_OPTIONS}
            value={countReason}
            error={shown?.reason}
            onValueChange={setCountReason}
          />
        ) : null}
        <TextAreaField
          label="Ghi chú"
          isRequired={reason === 'other'}
          rows={2}
          maxLength={500}
          value={note}
          error={shown?.note}
          onValueChange={setNote}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
