import {
  Button,
  ConfirmDialog,
  DataTable,
  formatIsoDateInTimeZone,
  type IDataTableColumn,
  Modal,
  Money,
  useToast,
} from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { dayText } from '../../reports/utils/report';
import { CATEGORY_LABELS, type CostType } from '../utils/cost';
import type { PlannedExpense } from '../utils/finance-query';
import { payPlannedExpense, removePlannedExpense } from '../utils/finance-writes';
import { ExpenseModal } from './expense-modal';
import { NO_PAYMENT, paymentBody, paymentError, PaymentFields } from './payment-fields';

interface IPlannedProps {
  readonly expense: PlannedExpense;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

const PayModal = ({ expense, onClose, onSaved }: IPlannedProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [paidOn, setPaidOn] = useState(() => formatIsoDateInTimeZone(new Date()));
  const [payment, setPayment] = useState(NO_PAYMENT);
  const [isChecked, setIsChecked] = useState(false);
  const wrongReference = paymentError(payment);

  const pay = async (): Promise<void> => {
    setIsChecked(true);
    if (!paidOn || wrongReference) return;
    const body = { expectedVersion: expense.version, paidOn, ...paymentBody(payment) };
    await write(async () => {
      await payPlannedExpense(expense.id, body, headersFor(body));
      await onSaved();
      notify({ tone: 'success', title: `Đã đưa ${expense.name} vào sổ chi phí.` });
      onClose();
    });
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title="Ghi nhận đã trả tiền"
      description="Khoản này sẽ vào sổ chi phí ở ngày trả tiền."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Đã trả khoản này
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void pay();
        }}
      >
        <p>
          {expense.name} · <Money amountVnd={expense.amountVnd} size="sm" />
        </p>
        <DateField
          label="Ngày trả tiền"
          isRequired
          value={paidOn}
          error={isChecked && !paidOn ? 'Chọn ngày.' : undefined}
          onValueChange={setPaidOn}
        />
        <PaymentFields value={payment} error={isChecked ? wrongReference : undefined} onChange={setPayment} />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};

const RemoveDialog = ({ expense, onClose, onSaved }: IPlannedProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  return (
    <ConfirmDialog
      isOpen
      tone="danger"
      title={`Bỏ ${expense.name}?`}
      description="Khoản này chưa trả tiền nên không ảnh hưởng sổ chi phí."
      confirmLabel="Bỏ khoản này"
      isConfirmDisabled={isBusy}
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      onConfirm={async () => {
        const body = { expectedVersion: expense.version };
        const { isDone } = await write(async () => {
          await removePlannedExpense(expense.id, body, headersFor(body));
          await onSaved();
        });
        if (!isDone) return;
        notify({ tone: 'success', title: `Đã bỏ ${expense.name}.` });
        onClose();
      }}
    >
      {problem ? <Alert>{problem}</Alert> : null}
    </ConfirmDialog>
  );
};

const COLUMNS: readonly IDataTableColumn<PlannedExpense>[] = [
  {
    key: 'plannedOn',
    header: 'Dự kiến trả',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ plannedOn }) => dayText(plannedOn),
  },
  {
    key: 'name',
    header: 'Khoản chi',
    isEssential: true,
    className: 'min-w-44',
    render: ({ name, category, note, documentCode }) => (
      <>
        <span className="font-medium">{name}</span> · {CATEGORY_LABELS[category]}
        <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
          {[documentCode, note].filter(Boolean).join(' · ')}
        </span>
      </>
    ),
  },
  {
    key: 'amountVnd',
    header: 'Số tiền',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ amountVnd }) => <Money amountVnd={amountVnd} size="sm" />,
  },
];

interface IPlannedTabProps {
  readonly planned: readonly PlannedExpense[];
  readonly types: readonly CostType[];
  readonly onSaved: () => Promise<void>;
}

/** What the shop still has to pay. No report counts it before the money left. */
export const PlannedTab = ({ planned, types, onSaved }: IPlannedTabProps) => {
  const [isAdding, setIsAdding] = useState(false);
  const [paying, setPaying] = useState<PlannedExpense>();
  const [removing, setRemoving] = useState<PlannedExpense>();
  const actions: IDataTableColumn<PlannedExpense> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    render: (expense) => (
      <span className="flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Đã trả ${expense.name}`}
          onClick={() => {
            setPaying(expense);
          }}
        >
          Đã trả
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Bỏ ${expense.name}`}
          onClick={() => {
            setRemoving(expense);
          }}
        >
          Bỏ
        </Button>
      </span>
    ),
  };
  return (
    <>
      <DataTable
        columns={[...COLUMNS, actions]}
        data={planned}
        rowKey={({ id }) => id}
        emptyText="Không còn khoản nào chờ thanh toán."
        storageKey="admin-planned-expenses"
        labels={{ tableRegion: 'Khoản chờ thanh toán', recordCount: (count) => `${count} khoản` }}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setIsAdding(true);
            }}
          >
            Ghi khoản chờ thanh toán
          </Button>
        }
      />
      {isAdding ? (
        <ExpenseModal
          isPlanned
          types={types}
          onSaved={onSaved}
          onClose={() => {
            setIsAdding(false);
          }}
        />
      ) : null}
      {paying ? (
        <PayModal
          expense={paying}
          onSaved={onSaved}
          onClose={() => {
            setPaying(undefined);
          }}
        />
      ) : null}
      {removing ? (
        <RemoveDialog
          expense={removing}
          onSaved={onSaved}
          onClose={() => {
            setRemoving(undefined);
          }}
        />
      ) : null}
    </>
  );
};
