import { Button, Checkbox, DataTable, type IDataTableColumn, Modal, StatusBadge, Switch, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { PartCondition } from '../utils/part';

type Draft = Omit<PartCondition, 'id' | 'key'> & Partial<Pick<PartCondition, 'id'>>;
const NEW: Draft = { name: '', nameEn: null, isNew: false, requiresDefect: false, isActive: true };

interface IConditionSectionProps {
  readonly conditions: readonly PartCondition[];
  readonly canManage: boolean;
  readonly onChanged: () => Promise<void>;
}

/** The conditions parts are sold in: an admin adds to them and hides what is no longer used. */
export const ConditionSection = ({ conditions, canManage, onChanged }: IConditionSectionProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const [draft, setDraft] = useState<Draft>();
  const [isChecked, setIsChecked] = useState(false);

  const open = (next: Draft): void => {
    clearProblem();
    setIsChecked(false);
    setDraft(next);
  };
  const save = async ({ id, name, nameEn, isNew, requiresDefect, isActive }: Draft): Promise<void> => {
    setIsChecked(true);
    if (!name.trim()) return;
    const { isDone } = await write(async () => {
      const body = { name: name.trim(), nameEn: (nameEn ?? '').trim() || null, isNew, requiresDefect, isActive };
      bodyOf(
        id === undefined
          ? await shopApi.POST('/api/v1/admin/part-conditions', { params: { header: headersFor(body) }, body })
          : await shopApi.PUT('/api/v1/admin/part-conditions/{conditionId}', {
              params: { path: { conditionId: id } },
              body,
            }),
      );
      await onChanged();
    });
    if (!isDone) return;
    setDraft(undefined);
    notify({ tone: 'success', title: `Đã lưu ${name.trim()}.` });
  };

  const columns: readonly IDataTableColumn<PartCondition>[] = [
    {
      key: 'name',
      header: 'Tình trạng',
      isEssential: true,
      render: ({ name, isActive }) => (
        <span className="flex items-center gap-2">
          {name}
          {isActive ? null : <StatusBadge size="sm" status="paused" label="Đang ẩn" />}
        </span>
      ),
    },
    { key: 'isNew', header: 'Tính là', render: ({ isNew }) => (isNew ? 'Hàng mới' : 'Hàng đã qua sử dụng') },
    {
      key: 'requiresDefect',
      header: 'Phải mô tả lỗi',
      render: ({ requiresDefect }) => (requiresDefect ? 'Có' : 'Không'),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">Thao tác</span>,
            isEssential: true,
            render: (condition: PartCondition) => (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Sửa ${condition.name}`}
                onClick={() => {
                  open(condition);
                }}
              >
                Sửa
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={conditions}
        rowKey={({ id }) => id}
        actions={
          canManage ? (
            <Button
              size="sm"
              onClick={() => {
                open(NEW);
              }}
            >
              Thêm tình trạng
            </Button>
          ) : undefined
        }
        labels={{ tableRegion: 'Các tình trạng đồ lẻ', recordCount: (count) => `${count} tình trạng` }}
      />
      {draft ? (
        <Modal
          isOpen
          onOpenChange={() => {
            if (!isBusy) setDraft(undefined);
          }}
          title={draft.id === undefined ? 'Thêm tình trạng đồ lẻ' : 'Sửa tình trạng đồ lẻ'}
          footer={
            <Button type="submit" form={formId} isLoading={isBusy}>
              Lưu tình trạng
            </Button>
          }
        >
          <form
            id={formId}
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save(draft);
            }}
          >
            <TextField
              label="Tên tình trạng"
              isRequired
              autoFocus
              maxLength={120}
              value={draft.name}
              error={isChecked && !draft.name.trim() ? 'Nhập tên tình trạng.' : undefined}
              onValueChange={(name) => {
                setDraft({ ...draft, name });
              }}
            />
            <TextField
              label="Tên tiếng Anh"
              maxLength={120}
              value={draft.nameEn ?? ''}
              onValueChange={(nameEn) => {
                setDraft({ ...draft, nameEn });
              }}
            />
            <Checkbox
              label="Tính là hàng mới"
              checked={draft.isNew}
              onCheckedChange={(checked) => {
                setDraft({ ...draft, isNew: checked === true });
              }}
            />
            <Checkbox
              label="Phải mô tả lỗi trước khi bán"
              checked={draft.requiresDefect}
              onCheckedChange={(checked) => {
                setDraft({ ...draft, requiresDefect: checked === true });
              }}
            />
            <Switch
              label="Đang dùng"
              checked={draft.isActive}
              onCheckedChange={(isActive) => {
                setDraft({ ...draft, isActive });
              }}
            />
            {problem ? <Alert>{problem}</Alert> : null}
          </form>
        </Modal>
      ) : null}
    </>
  );
};
