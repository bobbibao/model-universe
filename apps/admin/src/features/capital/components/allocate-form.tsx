import { FULL_SHARE_BPS, splitProfit } from '@mu/domain';
import { Button, formatVnd, Money, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { percentText } from '../../../lib/utils/percent';
import { allocateProfit, type ProfitShare } from '../utils/capital-writes';
import { NOTE_MAX } from './reason-form';

const PERCENT = /^\d{1,3}(?:[.,]\d{1,2})?$/;

/** `null` unless it is a percentage from 0 to 100 with at most two decimals. */
const shareBps = (text: string): number | null => {
  if (!PERCENT.test(text.trim())) return null;
  const bps = Math.round(Number(text.trim().replace(',', '.')) * 100);
  return bps <= FULL_SHARE_BPS ? bps : null;
};

interface IAllocateFormProps {
  readonly weekStart: string;
  readonly eligibleVnd: number;
  readonly netProfitVnd: number;
  readonly onSaved: () => Promise<void>;
}

/** Divides the profit of a week: what stays in the business is typed, the owner's part is the rest. */
export const AllocateForm = ({ weekStart, eligibleVnd, netProfitVnd, onSaved }: IAllocateFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [percent, setPercent] = useState('');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const reinvestBps = shareBps(percent);
  const parts = reinvestBps === null ? null : splitProfit(eligibleVnd, reinvestBps);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (reinvestBps === null || !parts || !note.trim()) return;
    const body: ProfitShare = {
      ...{ reinvestBps, withdrawBps: FULL_SHARE_BPS - reinvestBps, expectedEligibleVnd: eligibleVnd },
      note: note.trim(),
    };
    const { isDone } = await write(async () => {
      await allocateProfit(weekStart, body, headersFor(body));
      await onSaved();
    });
    if (isDone)
      notify({
        ...{ tone: 'success', title: 'Đã chia lợi nhuận tuần.' },
        description: `Giữ lại ${formatVnd(parts.reinvestVnd)}, chia cho chủ ${formatVnd(parts.withdrawVnd)}.`,
      });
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
      <p className="text-sm">
        Được chia: <Money amountVnd={eligibleVnd} size="md" />
        {eligibleVnd < netProfitVnd ? (
          <span className="block text-muted dark:text-bodydark">
            Đã bù {formatVnd(netProfitVnd - eligibleVnd)} tiền lỗ của các tuần khác.
          </span>
        ) : null}
      </p>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <TextField
          label="Giữ lại kinh doanh (%)"
          isRequired
          inputMode="decimal"
          autoComplete="off"
          placeholder="70"
          value={percent}
          error={isChecked && reinvestBps === null ? 'Nhập từ 0 đến 100, tối đa 2 số lẻ.' : undefined}
          onValueChange={setPercent}
        />
        <div aria-live="polite" className="space-y-1 text-sm">
          {parts && reinvestBps !== null ? (
            <>
              <p>
                Giữ lại: <strong>{formatVnd(parts.reinvestVnd)}</strong>
              </p>
              <p>
                Chia cho chủ ({percentText(FULL_SHARE_BPS - reinvestBps)}):{' '}
                <strong>{formatVnd(parts.withdrawVnd)}</strong>
              </p>
            </>
          ) : (
            <p className="text-muted dark:text-bodydark">Phần chia cho chủ là phần còn lại cho đủ 100%.</p>
          )}
        </div>
      </div>
      <TextAreaField
        label="Ghi chú"
        isRequired
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={isChecked && !note.trim() ? 'Ghi căn cứ chia.' : undefined}
        onValueChange={setNote}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Chia lợi nhuận
      </Button>
    </form>
  );
};
