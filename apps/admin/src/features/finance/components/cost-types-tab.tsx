import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  type IDataTableColumn,
  Modal,
  Money,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import {
  BASIS_LABELS,
  CATEGORY_LABELS,
  type CostBasis,
  type CostCategory,
  type CostType,
  isAsset,
  optionsOf,
} from '../utils/cost';
import { type CostTypeFields, createCostType, removeCostType, updateCostType } from '../utils/finance-writes';

const NAME_MAX = 100;
const UNIT_MAX = 30;

interface ICostTypeModalProps {
  /** `null` for a new one. */
  readonly type: CostType | null;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

const CostTypeModal = ({ type, onClose, onSaved }: ICostTypeModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [name, setName] = useState(type?.name ?? '');
  const [category, setCategory] = useState<CostCategory>(type?.category ?? 'PACKAGING');
  const [basis, setBasis] = useState<CostBasis>(type?.basis ?? 'ORDER');
  const [unit, setUnit] = useState(type?.unit ?? 'lần');
  const [unitCostVnd, setUnitCostVnd] = useState<number | null>(type?.unitCostVnd ?? null);
  const [isActive, setIsActive] = useState(type?.isActive ?? true);
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!name.trim() || !unit.trim() || unitCostVnd === null) return;
    const fields: CostTypeFields = { name: name.trim(), category, basis, unit: unit.trim(), unitCostVnd, isActive };
    await write(async () => {
      if (type) {
        const body = { ...fields, expectedVersion: type.version };
        await updateCostType(type.id, body, headersFor(body));
      } else await createCostType(fields, headersFor(fields));
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu ${fields.name}.` });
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
      title={type ? 'Sửa loại chi phí' : 'Thêm loại chi phí'}
      description="Đơn giá chỉ là gợi ý khi ghi nhận. Khoản đã ghi giữ nguyên tên và giá của lúc đó."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu loại chi phí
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
        <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
          <TextField
            label="Tên loại chi phí"
            isRequired
            maxLength={NAME_MAX}
            value={name}
            error={isChecked && !name.trim() ? 'Hãy nhập tên.' : undefined}
            onValueChange={setName}
          />
          <SelectField
            label="Phân loại"
            hint={isAsset(category) ? 'Tính là tiền ra, không trừ vào lợi nhuận.' : undefined}
            options={optionsOf(CATEGORY_LABELS)}
            value={category}
            onValueChange={(next) => {
              setCategory(next || 'OTHER');
            }}
          />
          <SelectField
            label="Cách tính"
            options={optionsOf(BASIS_LABELS)}
            value={basis}
            onValueChange={(next) => {
              setBasis(next || 'ACTUAL');
            }}
          />
          <TextField
            label="Đơn vị"
            isRequired
            maxLength={UNIT_MAX}
            value={unit}
            error={isChecked && !unit.trim() ? 'Hãy nhập đơn vị.' : undefined}
            onValueChange={setUnit}
          />
          <MoneyField
            label="Đơn giá thường dùng"
            isRequired
            valueVnd={unitCostVnd}
            error={isChecked && unitCostVnd === null ? 'Nhập đơn giá, có thể là 0.' : undefined}
            onValueVndChange={setUnitCostVnd}
          />
        </div>
        <Checkbox
          label="Đang dùng"
          checked={isActive}
          onCheckedChange={(checked) => {
            setIsActive(checked === true);
          }}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};

const COLUMNS: readonly IDataTableColumn<CostType>[] = [
  {
    key: 'name',
    header: 'Loại chi phí',
    isEssential: true,
    className: 'min-w-40',
    render: ({ name, category }) => (
      <>
        <span className="font-medium">{name}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{CATEGORY_LABELS[category]}</span>
      </>
    ),
  },
  { key: 'basis', header: 'Cách tính', className: 'whitespace-nowrap', render: ({ basis }) => BASIS_LABELS[basis] },
  {
    key: 'unitCostVnd',
    header: 'Đơn giá thường dùng',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ unitCostVnd, unit }) => (
      <>
        <Money amountVnd={unitCostVnd} size="sm" /> / {unit}
      </>
    ),
  },
  {
    key: 'isActive',
    header: 'Trạng thái',
    render: ({ isActive }) => (
      <StatusBadge status={isActive ? 'active' : 'paused'} label={isActive ? 'Đang dùng' : 'Ngừng dùng'} />
    ),
  },
];

interface ICostTypesTabProps {
  readonly types: readonly CostType[];
  readonly onSaved: () => Promise<void>;
}

/** What the shop spends money on, with the usual price of each. */
export const CostTypesTab = ({ types, onSaved }: ICostTypesTabProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const container = useRef<HTMLDivElement>(null);
  const [edited, setEdited] = useState<CostType | null>();
  const [removed, setRemoved] = useState<CostType>();

  useReturnFocus(edited !== undefined || removed !== undefined, container);

  const remove = async ({ id, name, version }: CostType): Promise<void> => {
    const body = { expectedVersion: version };
    await write(async () => {
      await removeCostType(id, body, headersFor({ id, ...body }));
      await onSaved();
      notify({ tone: 'success', title: `Đã xóa ${name} khỏi danh mục.` });
    });
    setRemoved(undefined);
  };

  const actions: IDataTableColumn<CostType> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    className: 'whitespace-nowrap',
    render: (type) => (
      <>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Sửa ${type.name}`}
          onClick={() => {
            setEdited(type);
          }}
        >
          Sửa
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-danger"
          aria-label={`Xóa ${type.name}`}
          onClick={() => {
            setRemoved(type);
          }}
        >
          Xóa
        </Button>
      </>
    ),
  };

  return (
    <div ref={container} className="space-y-4">
      {problem ? <Alert>{problem}</Alert> : null}
      <DataTable
        columns={[...COLUMNS, actions]}
        data={types}
        rowKey={({ id }) => id}
        emptyText="Chưa có loại chi phí. Thêm loại đầu tiên: thùng carton, chống sốc, nhân công."
        storageKey="admin-cost-types"
        labels={{ tableRegion: 'Loại chi phí', recordCount: (count) => `${count} loại` }}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEdited(null);
            }}
          >
            Thêm loại chi phí
          </Button>
        }
      />
      {edited !== undefined ? (
        <CostTypeModal
          type={edited}
          onSaved={onSaved}
          onClose={() => {
            setEdited(undefined);
          }}
        />
      ) : null}
      {removed ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            if (!isBusy) setRemoved(undefined);
          }}
          tone="danger"
          title={`Xóa ${removed.name}?`}
          description="Loại này không còn trong danh mục. Các khoản đã ghi nhận vẫn giữ nguyên."
          confirmLabel="Xóa"
          cancelLabel="Giữ lại"
          onConfirm={() => remove(removed)}
        />
      ) : null}
    </div>
  );
};
