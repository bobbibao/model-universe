import { Button, DataTable, type IDataTableColumn, Modal, Money, useToast } from '@mu/ui';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { DateField, TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { orderCode, orderPath } from '../../orders/utils/order';
import { dayText } from '../../reports/utils/report';
import { CATEGORY_LABELS, type CostType, PAYMENT_LABELS } from '../utils/cost';
import { ExpenseModal, NOTE_MAX } from './expense-modal';
import { type Expense, type ExpensePage, PER_PAGE } from '../utils/finance-query';
import { reverseExpense } from '../utils/finance-writes';

interface IReversalModalProps {
  readonly expense: Expense;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** Nothing in the books is changed or removed: a mistake gets an opposite entry. */
const ReversalModal = ({ expense, onClose, onSaved }: IReversalModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [note, setNote] = useState('');
  const [day, setDay] = useState(expense.incurredOn);
  const [isChecked, setIsChecked] = useState(false);

  const reverse = async (): Promise<void> => {
    setIsChecked(true);
    const body = { note: note.trim(), ...(day !== expense.incurredOn && { incurredOn: day }) };
    if (!body.note || !day) return;
    await write(async () => {
      await reverseExpense(expense.id, body, headersFor(body));
      await onSaved();
      notify({ tone: 'success', title: `Đã đảo chi phí #${expense.id}.` });
      onClose();
    });
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={`Đảo khoản #${expense.id}`}
      description="Khoản gốc vẫn được giữ. Hãy ghi nhận lại với thông tin đúng nếu cần."
      footer={
        <Button type="submit" form={formId} variant="danger" isLoading={isBusy}>
          Đảo khoản này
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void reverse();
        }}
      >
        <p>
          {expense.name} · {dayText(expense.incurredOn)} · <Money amountVnd={expense.amountVnd} size="sm" />
        </p>
        <DateField
          label="Ngày của khoản đảo"
          isRequired
          hint="Ghi nhầm thì giữ ngày cũ. Được trả lại tiền thì chọn ngày nhận lại."
          value={day}
          error={isChecked && !day ? 'Chọn ngày.' : undefined}
          onValueChange={setDay}
        />
        <TextAreaField
          label="Lý do điều chỉnh"
          isRequired
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          error={isChecked && !note.trim() ? 'Ghi rõ lý do.' : undefined}
          onValueChange={setNote}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};

const COLUMNS: readonly IDataTableColumn<Expense>[] = [
  {
    key: 'incurredOn',
    header: 'Ngày',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, incurredOn, reversesId, isReversed }) => (
      <>
        {dayText(incurredOn)}
        <span className="block text-xs text-muted dark:text-bodydark">
          #{id}
          {reversesId ? ` · đảo #${reversesId}` : isReversed ? ' · đã đảo' : ''}
        </span>
      </>
    ),
  },
  {
    key: 'name',
    header: 'Chi phí',
    isEssential: true,
    className: 'min-w-44',
    render: ({ name, category, note, documentCode, buybackRequestId }) => (
      <>
        <span className="font-medium">{name}</span> · {CATEGORY_LABELS[category]}
        <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
          {documentCode ? `${documentCode} · ` : null}
          {buybackRequestId === null ? (
            note
          ) : (
            <Link to={`/buyback/${buybackRequestId}`} className="hover:underline">
              Trả tiền thu mua #{buybackRequestId}
            </Link>
          )}
        </span>
      </>
    ),
  },
  {
    key: 'orderId',
    header: 'Đơn hàng',
    className: 'whitespace-nowrap',
    render: ({ orderId }) =>
      orderId === null ? (
        'Chi phí chung'
      ) : (
        <Link to={orderPath(orderId)} className="hover:underline">
          {orderCode(orderId)}
        </Link>
      ),
  },
  {
    key: 'quantity',
    header: 'Lượng × đơn giá',
    className: 'whitespace-nowrap',
    render: ({ quantity, unit, unitCostVnd }) => (
      <>
        {quantity.toLocaleString('vi-VN')} {unit} × <Money amountVnd={unitCostVnd} size="sm" />
      </>
    ),
  },
  {
    key: 'amountVnd',
    header: 'Thành tiền',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ amountVnd, paymentMethod }) => (
      <>
        <Money amountVnd={amountVnd} size="sm" />
        {paymentMethod ? (
          <span className="block text-xs text-muted dark:text-bodydark">{PAYMENT_LABELS[paymentMethod]}</span>
        ) : null}
      </>
    ),
  },
];

interface IExpensesTabProps {
  readonly expenses: ExpensePage;
  readonly types: readonly CostType[];
  readonly isLoading: boolean;
  readonly toolbar: ReactNode;
  readonly onPageChange: (page: number) => void;
  readonly onSaved: () => Promise<void>;
}

/** What the shop spent in the period. */
export const ExpensesTab = ({ expenses, types, isLoading, toolbar, onPageChange, onSaved }: IExpensesTabProps) => {
  const container = useRef<HTMLDivElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [reversed, setReversed] = useState<Expense>();

  useReturnFocus(isAdding || reversed !== undefined, container);
  const { items, page, total } = expenses;
  const actions: IDataTableColumn<Expense> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    render: (expense) =>
      expense.reversesId === null && !expense.isReversed ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Đảo khoản #${expense.id}`}
          onClick={() => {
            setReversed(expense);
          }}
        >
          Đảo khoản
        </Button>
      ) : null,
  };
  return (
    <div ref={container}>
      {toolbar}
      <DataTable
        columns={[...COLUMNS, actions]}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText='Chưa ghi nhận chi phí nào trong kỳ. Bấm "Ghi nhận chi phí" để thêm khoản chi đầu tiên.'
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={onPageChange}
        storageKey="admin-expenses"
        labels={{ tableRegion: 'Sổ chi phí', recordCount: (count) => `${count} khoản` }}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setIsAdding(true);
            }}
          >
            Ghi nhận chi phí
          </Button>
        }
      />
      {isAdding ? (
        <ExpenseModal
          types={types}
          onSaved={onSaved}
          onClose={() => {
            setIsAdding(false);
          }}
        />
      ) : null}
      {reversed ? (
        <ReversalModal
          expense={reversed}
          onSaved={onSaved}
          onClose={() => {
            setReversed(undefined);
          }}
        />
      ) : null}
    </div>
  );
};
