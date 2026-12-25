import { Button, ConfirmDialog, formatDate, FormPageSection, formatVnd, Money, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusWhenLost, useReturnFocus } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import {
  CONDITION_LABELS,
  REASON_LABELS,
  type ReceivedCondition,
  type ReturnCase,
  type ReturnLine,
} from '../utils/return';
import { restockLine, reviewReturn } from '../utils/return-writes';

const NOTE_MAX = 1000;
const CONDITIONS = (Object.keys(CONDITION_LABELS) as ReceivedCondition[]).map((value) => ({
  value,
  label: CONDITION_LABELS[value],
}));

interface IFinding {
  readonly condition: ReceivedCondition | '';
  readonly refundVnd: number | null;
}

interface IGoodsProps {
  readonly value: ReturnCase;
  readonly onChanged: () => Promise<void>;
}

const LineTitle = ({ line: { productName, quantity, reason, unitPriceVnd } }: { readonly line: ReturnLine }) => (
  <div>
    <p className="font-medium wrap-anywhere">
      {productName} × {quantity}
    </p>
    <p className="text-muted dark:text-bodydark">
      {REASON_LABELS[reason]} · <Money amountVnd={unitPriceVnd} size="sm" />
    </p>
  </div>
);

/** What arrived, in which condition, and how much the shop would give back for it. */
const Intake = ({ value, onChanged }: IGoodsProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const container = useRef<HTMLDivElement>(null);
  const { id, lines, refundLimits } = value;
  const maxOf = (lineId: number): number | null =>
    refundLimits?.lines.find((limit) => limit.lineId === lineId)?.maxVnd ?? null;
  const [findings, setFindings] = useState<Readonly<Record<number, IFinding>>>(() =>
    Object.fromEntries(lines.map(({ id: lineId }) => [lineId, { condition: '', refundVnd: maxOf(lineId) }])),
  );
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState<'RECEIVED' | 'REJECTED'>();
  const [isRejecting, setIsRejecting] = useState(false);

  useReturnFocus(isRejecting, container);

  const change = (lineId: number, values: Partial<IFinding>): void => {
    setFindings((current) => ({
      ...current,
      [lineId]: { ...(current[lineId] ?? { condition: '', refundVnd: null }), ...values },
    }));
  };

  const refundErrorOf = (refundVnd: number | null, maxVnd: number | null): string | undefined => {
    if (refundVnd === null) return 'Nhập số tiền, có thể là 0.';
    if (maxVnd !== null && refundVnd > maxVnd) return `Không vượt quá ${formatVnd(maxVnd)}.`;
    return undefined;
  };

  const receive = async (): Promise<void> => {
    setChecked('RECEIVED');
    const complete = lines.flatMap(({ id: lineId }) => {
      const { condition = '', refundVnd = null } = findings[lineId] ?? {};
      if (!condition || refundVnd === null || refundErrorOf(refundVnd, maxOf(lineId))) return [];
      return [{ lineId, condition, refundAmountVnd: refundVnd }];
    });
    if (complete.length < lines.length) {
      focusFirstError(container);
      return;
    }
    await write(async () => {
      await reviewReturn(id, { decision: 'RECEIVED', findings: complete, note: note.trim() || null });
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi nhận hàng thực nhận.' });
    });
  };

  const askToReject = (): void => {
    setChecked('REJECTED');
    if (!note.trim()) {
      focusFirstError(container);
      return;
    }
    setIsRejecting(true);
  };
  const reject = async (): Promise<void> => {
    await write(async () => {
      await reviewReturn(id, { decision: 'REJECTED', note: note.trim() });
      await onChanged();
      notify({ tone: 'success', title: 'Đã từ chối yêu cầu.' });
    });
    setIsRejecting(false);
  };

  return (
    <div ref={container} className="space-y-5 text-sm">
      {lines.map((line) => {
        const { condition, refundVnd } = findings[line.id] ?? { condition: '', refundVnd: null };
        const maxVnd = maxOf(line.id);
        return (
          <div key={line.id} className="space-y-3 rounded-control border border-ivory-line p-4 dark:border-strokedark">
            <LineTitle line={line} />
            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
              <SelectField
                label="Tình trạng thực nhận"
                isRequired
                placeholder="Chọn tình trạng"
                options={CONDITIONS}
                value={condition}
                error={checked === 'RECEIVED' && !condition ? 'Chọn tình trạng.' : undefined}
                onValueChange={(next) => {
                  change(line.id, { condition: next });
                }}
              />
              <MoneyField
                label="Đề xuất hoàn"
                hint={maxVnd === null ? undefined : `Tối đa ${formatVnd(maxVnd)}.`}
                isRequired
                valueVnd={refundVnd}
                error={checked === 'RECEIVED' ? refundErrorOf(refundVnd, maxVnd) : undefined}
                onValueVndChange={(amountVnd) => {
                  change(line.id, { refundVnd: amountVnd });
                }}
              />
            </div>
          </div>
        );
      })}
      <TextAreaField
        label="Thông tin kiểm tra"
        hint="Bắt buộc khi từ chối. Khách thấy lý do từ chối."
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={checked === 'REJECTED' && !note.trim() ? 'Ghi rõ lý do từ chối.' : undefined}
        onValueChange={setNote}
      />
      <p className="text-muted dark:text-bodydark">
        Bước này chỉ ghi tình trạng và đề xuất. Tiền được hoàn và hàng được nhập lại kho ở các bước sau.
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button isLoading={isBusy && !isRejecting} onClick={() => void receive()}>
          Ghi nhận đã nhận hàng
        </Button>
        <Button variant="ghost" className="text-danger" disabled={isBusy} onClick={askToReject}>
          Từ chối yêu cầu
        </Button>
      </div>
      {isRejecting ? (
        <ConfirmDialog
          isOpen
          onOpenChange={setIsRejecting}
          tone="danger"
          title={`Từ chối yêu cầu #${id}?`}
          description="Khách nhận được lý do đã ghi."
          confirmLabel="Từ chối"
          cancelLabel="Quay lại"
          onConfirm={reject}
        />
      ) : null}
    </div>
  );
};

/** The goods of a return: what the customer says, what arrived, and what went back on the shelf. */
export const GoodsSection = ({ value, canManage, onChanged }: IGoodsProps & { readonly canManage: boolean }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const section = useRef<HTMLElement>(null);
  const [restocking, setRestocking] = useState<ReturnLine>();

  useReturnFocus(restocking !== undefined, section);

  const handleChanged = async (): Promise<void> => {
    await onChanged();
    focusWhenLost(section);
  };

  const restock = async (line: ReturnLine): Promise<void> => {
    await write(async () => {
      await restockLine(value.id, line.id);
      await handleChanged();
      notify({ tone: 'success', title: `Đã nhập lại ${line.quantity} ${line.productName} vào kho.` });
    });
    setRestocking(undefined);
  };

  return (
    <FormPageSection ref={section} title="Hàng khách gửi lại">
      {canManage && value.status === 'REQUESTED' ? (
        <Intake value={value} onChanged={handleChanged} />
      ) : (
        <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
          {value.lines.map((line) => (
            <li key={line.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="space-y-1">
                <LineTitle line={line} />
                {line.condition ? (
                  <p>
                    {CONDITION_LABELS[line.condition]} · đề xuất hoàn{' '}
                    <Money amountVnd={line.refundAmountVnd ?? 0} size="sm" />
                  </p>
                ) : null}
              </div>
              {line.restockedAt ? <p>Đã nhập lại kho {formatDate(line.restockedAt)}</p> : null}
              {canManage && line.condition && line.condition !== 'damaged' && !line.restockedAt ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setRestocking(line);
                  }}
                >
                  Nhập lại vào kho
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {value.adminNote ? <p className="text-sm wrap-anywhere">Thông tin kiểm tra: {value.adminNote}</p> : null}
      {problem ? <Alert>{problem}</Alert> : null}
      {restocking ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            if (!isBusy) setRestocking(undefined);
          }}
          title="Nhập lại vào kho?"
          description={`Đưa ${restocking.quantity} ${restocking.productName} trở lại kho có thể bán.`}
          confirmLabel="Nhập lại vào kho"
          cancelLabel="Để sau"
          onConfirm={() => restock(restocking)}
        />
      ) : null}
    </FormPageSection>
  );
};
