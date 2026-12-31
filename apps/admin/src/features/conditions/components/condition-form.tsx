import { isInConditionBranch } from '@mu/domain';
import { Button, Checkbox, FormField } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { type ConditionNode, ITEM_TYPE_OPTIONS, pathLabel } from '../utils/condition-tree';
import type { ConditionDraft } from '../utils/condition-writes';

const PURPOSES = [
  { value: 'group', label: 'Nhóm · gom các nhánh' },
  { value: 'condition', label: 'Tình trạng · được chọn' },
] as const;

const SELECTION_MODES = [
  { value: 'multiple', label: 'Chọn nhiều nhánh' },
  { value: 'single', label: 'Chỉ chọn một nhánh' },
] as const;

const AVAILABILITY = [
  { value: 'active', label: 'Cho phép chọn mới' },
  { value: 'retired', label: 'Ngừng dùng · giữ lịch sử' },
] as const;

const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 2000;
const WHOLE_NUMBER = /^-?\d{1,9}$/;

interface IConditionFormProps {
  readonly nodes: readonly ConditionNode[];
  /** The condition on screen; without one the form adds a new one. */
  readonly node: ConditionNode | undefined;
  readonly draft: ConditionDraft;
  readonly onDraftChange: (draft: ConditionDraft) => void;
  readonly problem: string | undefined;
  readonly isBusy: boolean;
  readonly onSave: () => void;
  readonly onAddChild: () => void;
  readonly onRemove: () => void;
}

export const ConditionForm = ({
  nodes,
  node,
  draft,
  onDraftChange,
  problem,
  isBusy,
  onSave,
  onAddChild,
  onRemove,
}: IConditionFormProps) => {
  const form = useRef<HTMLFormElement>(null);
  const [sortOrderText, setSortOrderText] = useState(() => String(draft.sortOrder));
  const [isChecked, setIsChecked] = useState(false);

  const set = (change: Partial<ConditionDraft>): void => {
    onDraftChange({ ...draft, ...change });
  };
  const parents = nodes
    .filter(({ id }) => !node || !isInConditionBranch(id, node.id, nodes))
    .map(({ id }) => ({ value: String(id), label: pathLabel(id, nodes) }));

  const nameError = !draft.nameVi.trim() ? 'Nhập tên tiếng Việt.' : undefined;
  const sortOrderError = WHOLE_NUMBER.test(sortOrderText.trim()) ? undefined : 'Nhập số nguyên.';
  const itemTypesError = draft.itemTypes.length === 0 ? 'Chọn ít nhất một loại hàng.' : undefined;

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-5 rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (nameError || sortOrderError || itemTypesError) {
          focusFirstError(form);
          return;
        }
        onSave();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{node ? node.nameVi : 'Nhánh mới'}</h2>
        {node ? (
          <Button variant="secondary" size="sm" onClick={onAddChild}>
            Thêm nhánh con
          </Button>
        ) : null}
      </div>
      <fieldset disabled={isBusy} className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Tên tiếng Việt"
          isRequired
          maxLength={MAX_NAME_LENGTH}
          value={draft.nameVi}
          error={isChecked ? nameError : undefined}
          onValueChange={(nameVi) => {
            set({ nameVi });
          }}
        />
        <TextField
          label="Tên tiếng Anh"
          maxLength={MAX_NAME_LENGTH}
          value={draft.nameEn}
          onValueChange={(nameEn) => {
            set({ nameEn });
          }}
        />
        <SelectField
          label="Nhánh cha / chuyển đến"
          emptyLabel="Nhánh gốc"
          options={parents}
          value={draft.parentId === null ? '' : String(draft.parentId)}
          onValueChange={(parentId) => {
            set({ parentId: parentId === '' ? null : Number(parentId) });
          }}
        />
        <TextField
          label="Thứ tự hiển thị"
          type="number"
          step={1}
          value={sortOrderText}
          error={isChecked ? sortOrderError : undefined}
          onValueChange={(next) => {
            setSortOrderText(next);
            const trimmed = next.trim();
            if (WHOLE_NUMBER.test(trimmed)) set({ sortOrder: Number(trimmed) });
          }}
        />
        <SelectField
          label="Vai trò của nhánh"
          options={PURPOSES}
          value={draft.selectable ? 'condition' : 'group'}
          onValueChange={(purpose) => {
            set({ selectable: purpose === 'condition' });
          }}
        />
        <SelectField
          label="Quy tắc chọn nhánh con"
          options={SELECTION_MODES}
          value={draft.selectionMode}
          onValueChange={(selectionMode) => {
            set({ selectionMode: selectionMode || 'multiple' });
          }}
        />
        <FormField label="Loại hàng áp dụng" isRequired error={isChecked ? itemTypesError : undefined}>
          <div className="flex min-h-11 flex-wrap items-center gap-5">
            {ITEM_TYPE_OPTIONS.map(({ value, label }) => (
              <Checkbox
                key={value}
                label={label}
                hasError={isChecked && Boolean(itemTypesError)}
                checked={draft.itemTypes.includes(value)}
                onCheckedChange={(checked) => {
                  const others = draft.itemTypes.filter((itemType) => itemType !== value);
                  set({ itemTypes: checked === true ? [...others, value] : others });
                }}
              />
            ))}
          </div>
        </FormField>
        <SelectField
          label="Sử dụng"
          options={AVAILABILITY}
          value={draft.isActive ? 'active' : 'retired'}
          onValueChange={(availability) => {
            set({ isActive: availability === 'active' });
          }}
        />
        <TextAreaField
          label="Mô tả"
          className="sm:col-span-2"
          rows={2}
          maxLength={MAX_DESCRIPTION_LENGTH}
          value={draft.description ?? ''}
          onValueChange={(description) => {
            set({ description: description || null });
          }}
        />
      </fieldset>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {node ? (
          <>
            <span className="mr-auto text-sm text-muted dark:text-bodydark">
              {node.productCount} sản phẩm dùng nhánh này
            </span>
            <Button variant="danger" disabled={isBusy} onClick={onRemove}>
              Xóa nhánh
            </Button>
          </>
        ) : null}
        <Button type="submit" isLoading={isBusy}>
          Lưu nhánh
        </Button>
      </div>
    </form>
  );
};
