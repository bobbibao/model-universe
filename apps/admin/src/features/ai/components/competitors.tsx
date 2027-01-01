import { Badge, Button, DataTable, type IDataTableColumn, Modal, Switch, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { useOutletContext, useRevalidator } from 'react-router';
import type { IAdminSession } from '../../session/utils/session';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { type Competitor, type CompetitorDraft, isWebAddress, MAX_LENGTHS, textOrNull } from '../utils/market';
import { type IRemoval, RemoveDialog } from './remove-dialog';

const PATH = '/api/v1/admin/market/competitors';

interface IForm {
  /** Without an id the competitor is new. */
  readonly id?: number;
  readonly name: string;
  readonly website: string;
  readonly notes: string;
  readonly isActive: boolean;
}

export const Competitors = ({ competitors }: { readonly competitors: readonly Competitor[] }) => {
  const { revalidate } = useRevalidator();
  const { role } = useOutletContext<IAdminSession>();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const formId = useId();
  const [form, setForm] = useState<IForm>();
  const [isChecked, setIsChecked] = useState(false);
  const [removal, setRemoval] = useState<IRemoval>();

  const open = (next: IForm): void => {
    clearProblem();
    setIsChecked(false);
    setForm(next);
  };
  const errors = {
    name: form && form.name.trim().length < 2 ? 'Vui lòng nhập tên đối thủ.' : undefined,
    website:
      form?.website.trim() && !isWebAddress(form.website)
        ? 'Hãy nhập địa chỉ đầy đủ, bắt đầu bằng https://.'
        : undefined,
  };

  const save = async (): Promise<void> => {
    if (!form) return;
    setIsChecked(true);
    if (errors.name ?? errors.website) return;
    const body: CompetitorDraft = {
      name: form.name.trim(),
      website: textOrNull(form.website),
      notes: textOrNull(form.notes),
      isActive: form.isActive,
    };
    const { isDone } = await write(async () => {
      const headers = headersFor([form.id, body]);
      bodyOf(
        form.id === undefined
          ? await shopApi.POST(PATH, { headers, body })
          : await shopApi.PUT(`${PATH}/{competitorId}`, { params: { path: { competitorId: form.id } }, headers, body }),
      );
      await revalidate();
    });
    if (!isDone) return;
    setForm(undefined);
    notify({ tone: 'success', title: `Đã lưu ${body.name}.` });
  };

  const remove = async ({ id, name }: Competitor): Promise<void> => {
    const { isDone } = await write(async () => {
      const params = { path: { competitorId: id } };
      bodyOf(await shopApi.POST(`${PATH}/{competitorId}/remove`, { params, headers: headersFor(id) }));
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: `Đã xóa ${name}.` });
  };

  const columns: readonly IDataTableColumn<Competitor>[] = [
    {
      key: 'name',
      header: 'Đối thủ',
      isEssential: true,
      className: 'min-w-40',
      render: ({ name, notes }) => (
        <>
          <span className="font-medium">{name}</span>
          {notes ? <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">{notes}</span> : null}
        </>
      ),
    },
    {
      key: 'website',
      header: 'Website',
      render: ({ website }) =>
        website ? (
          <a href={website} target="_blank" rel="noreferrer" className="break-all hover:underline">
            {website}
          </a>
        ) : (
          '—'
        ),
    },
    {
      key: 'isActive',
      header: 'Theo dõi',
      render: ({ isActive }) => (
        <Badge tone={isActive ? 'success' : 'neutral'}>{isActive ? 'Đang theo dõi' : 'Tạm dừng'}</Badge>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: (competitor) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sửa ${competitor.name}`}
            onClick={() => {
              open({ ...competitor, website: competitor.website ?? '', notes: competitor.notes ?? '' });
            }}
          >
            Sửa
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger"
            aria-label={`Xóa ${competitor.name}`}
            onClick={() => {
              clearProblem();
              setRemoval({
                title: `Xóa đối thủ ${competitor.name}?`,
                description: 'Mọi giá và chương trình đã ghi nhận của đối thủ này cũng bị xóa.',
                remove: () => remove(competitor),
              });
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      {problem && !form ? <Alert>{problem}</Alert> : null}
      <DataTable
        columns={role === 'ADMIN' ? columns : columns.filter(({ key }) => key !== 'actions')}
        data={competitors}
        rowKey={({ id }) => id}
        emptyText="Chưa có đối thủ. Hãy thêm 3 đến 5 đối thủ trực tiếp để AI theo dõi giá."
        actions={
          role === 'ADMIN' ? (
            <Button
              size="sm"
              onClick={() => {
                open({ name: '', website: '', notes: '', isActive: true });
              }}
            >
              Thêm đối thủ
            </Button>
          ) : undefined
        }
        labels={{ tableRegion: 'Các đối thủ', recordCount: (count) => `${count} đối thủ` }}
      />
      <Modal
        isOpen={form !== undefined}
        onOpenChange={() => {
          if (!isBusy) setForm(undefined);
        }}
        title={form?.id === undefined ? 'Thêm đối thủ' : 'Sửa đối thủ'}
        footer={
          <Button type="submit" form={formId} isLoading={isBusy}>
            Lưu đối thủ
          </Button>
        }
      >
        {form ? (
          <form
            id={formId}
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <TextField
              label="Tên đối thủ"
              isRequired
              autoFocus
              maxLength={MAX_LENGTHS.name}
              value={form.name}
              error={isChecked ? errors.name : undefined}
              onValueChange={(name) => {
                setForm({ ...form, name });
              }}
            />
            <TextField
              label="Website riêng"
              hint="Không dùng địa chỉ trên sàn thương mại điện tử."
              inputMode="url"
              maxLength={MAX_LENGTHS.address}
              value={form.website}
              error={isChecked ? errors.website : undefined}
              onValueChange={(website) => {
                setForm({ ...form, website });
              }}
            />
            <TextAreaField
              label="Ghi chú"
              maxLength={MAX_LENGTHS.notes}
              value={form.notes}
              onValueChange={(notes) => {
                setForm({ ...form, notes });
              }}
            />
            <Switch
              label="Đang theo dõi"
              checked={form.isActive}
              onCheckedChange={(isActive) => {
                setForm({ ...form, isActive });
              }}
            />
            {problem ? <Alert>{problem}</Alert> : null}
          </form>
        ) : null}
      </Modal>
      <RemoveDialog
        removal={removal}
        onClose={() => {
          setRemoval(undefined);
        }}
      />
    </>
  );
};
