import { Button, formatVnd, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import type { ProfitWeekDetail } from '../utils/capital';
import { closeWeek, type WeekClosing } from '../utils/capital-writes';
import { NOTE_MAX } from './reason-form';

const SOURCES = [
  { value: 'REPORT', label: 'Theo sổ của cửa hàng' },
  { value: 'MANUAL', label: 'Số tôi đã kiểm tra' },
] as const;
const SIGNS = [
  { value: 'gain', label: 'Lãi' },
  { value: 'loss', label: 'Lỗ' },
] as const;

interface ICloseWeekFormProps {
  readonly week: ProfitWeekDetail;
  readonly onSaved: () => Promise<void>;
}

/** Writes down what the week earned: the profit of the books, or one the owner checked where the books cannot know it. */
export const CloseWeekForm = ({ week, onSaved }: ICloseWeekFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const booked = week.report.profitVnd;
  const [source, setSource] = useState<'REPORT' | 'MANUAL'>(booked === null ? 'MANUAL' : 'REPORT');
  const [sign, setSign] = useState<'gain' | 'loss'>('gain');
  const [amountVnd, setAmountVnd] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const isBooked = source === 'REPORT' && booked !== null;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!note.trim() || (!isBooked && amountVnd === null)) return;
    const version = { expectedVersion: week.result?.version ?? 0, note: note.trim() };
    const typed = amountVnd ?? 0;
    const netProfitVnd = isBooked ? booked : sign === 'loss' && typed > 0 ? -typed : typed;
    const body: WeekClosing = isBooked
      ? { ...version, source: 'REPORT', expectedProfitVnd: netProfitVnd }
      : { ...version, source: 'MANUAL', netProfitVnd };
    const { isDone } = await write(async () => {
      await closeWeek(week.weekStart, body, headersFor(body));
      await onSaved();
    });
    if (isDone) notify({ tone: 'success', title: `Đã chốt lợi nhuận tuần: ${formatVnd(netProfitVnd)}.` });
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
      {booked === null ? null : (
        <SelectField
          label="Lấy lợi nhuận từ"
          isRequired
          options={SOURCES}
          value={source}
          onValueChange={(next) => {
            setSource(next || 'REPORT');
          }}
        />
      )}
      {isBooked ? (
        <p className="text-sm">
          Lợi nhuận sẽ chốt: <strong>{formatVnd(booked)}</strong>
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-[8rem_1fr]">
          <SelectField
            label="Kết quả"
            isRequired
            options={SIGNS}
            value={sign}
            onValueChange={(next) => {
              setSign(next || 'gain');
            }}
          />
          <MoneyField
            label="Lợi nhuận hoặc khoản lỗ của tuần"
            isRequired
            hint="Đã trừ giá vốn và mọi chi phí của tuần."
            valueVnd={amountVnd}
            error={isChecked && amountVnd === null ? 'Nhập số tiền, có thể là 0.' : undefined}
            onValueVndChange={setAmountVnd}
          />
        </div>
      )}
      <TextAreaField
        label={week.result ? 'Vì sao chốt lại' : 'Căn cứ'}
        isRequired
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={isChecked && !note.trim() ? 'Ghi căn cứ hoặc lý do.' : undefined}
        onValueChange={setNote}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        {week.result ? 'Chốt lại lợi nhuận' : 'Chốt lợi nhuận tuần'}
      </Button>
    </form>
  );
};
