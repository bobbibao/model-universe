import { Button, ConfirmDialog, DataTable, type IDataTableColumn, ListPage, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { type Category, loadCategories } from '../utils/categories';

interface ICategoryDraft {
  /** Without an id the category is new. */
  readonly id?: number;
  readonly name: string;
  readonly slug: string;
}

const PATH = '/api/v1/admin/categories/{categoryId}';
const MAX_LENGTH = 255;

const saveCategory = async (
  { id, name, slug }: ICategoryDraft,
  headersFor: (request: unknown) => { readonly 'idempotency-key': string },
): Promise<void> => {
  const body = { name: name.trim(), slug: slug.trim() };
  assertDone(
    id === undefined
      ? await shopApi.POST('/api/v1/admin/categories', { body, params: { header: headersFor(body) } })
      : await shopApi.PUT(PATH, { params: { path: { categoryId: id } }, body }),
  );
};

export { loadCategories as loader };

export const Page = () => {
  const categories = useLoaderData<typeof loadCategories>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const formId = useId();
  const [draft, setDraft] = useState<ICategoryDraft>();
  const [removed, setRemoved] = useState<Category>();
  const [nameError, setNameError] = useState<string>();

  const open = (next: ICategoryDraft): void => {
    clearProblem();
    setNameError(undefined);
    setDraft(next);
  };

  const save = async (): Promise<void> => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setNameError('Vui lòng nhập tên nhóm sản phẩm.');
      return;
    }
    setNameError(undefined);
    const { isDone } = await write(async () => {
      await saveCategory(draft, headersFor);
      await revalidate();
    });
    if (!isDone) return;
    setDraft(undefined);
    notify({ tone: 'success', title: `Đã lưu ${draft.name.trim()}.` });
  };

  const remove = async ({ id, name }: Category): Promise<void> => {
    const { isDone } = await write(async () => {
      assertDone(await shopApi.DELETE(PATH, { params: { path: { categoryId: id } } }));
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: `Đã xóa ${name}.` });
  };

  const columns: readonly IDataTableColumn<Category>[] = [
    { key: 'name', header: 'Tên nhóm', isSortable: true, className: 'min-w-44' },
    { key: 'slug', header: 'Đường dẫn', className: 'whitespace-nowrap' },
    { key: 'productCount', header: 'Số sản phẩm', isSortable: true, className: 'tabular-nums' },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: (category) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sửa ${category.name}`}
            onClick={() => {
              open(category);
            }}
          >
            Sửa
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger"
            aria-label={`Xóa ${category.name}`}
            onClick={() => {
              clearProblem();
              setRemoved(category);
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];

  return (
    <ListPage
      isFitted
      title="Nhóm sản phẩm"
      actions={
        <Button
          onClick={() => {
            open({ name: '', slug: '' });
          }}
        >
          Thêm nhóm
        </Button>
      }
      banner={problem && !draft ? <Alert>{problem}</Alert> : undefined}
    >
      <DataTable
        columns={columns}
        data={categories}
        rowKey={({ id }) => id}
        emptyText='Chưa có nhóm sản phẩm nào. Bấm "Thêm nhóm" để tạo nhóm đầu tiên.'
        labels={{ tableRegion: 'Các nhóm sản phẩm', recordCount: (count) => `${count} nhóm` }}
      />
      <Modal
        isOpen={draft !== undefined}
        onOpenChange={() => {
          if (!isBusy) setDraft(undefined);
        }}
        title={draft?.id === undefined ? 'Thêm nhóm sản phẩm' : 'Sửa nhóm sản phẩm'}
        footer={
          <Button type="submit" form={formId} isLoading={isBusy}>
            Lưu nhóm
          </Button>
        }
      >
        {draft ? (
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
              label="Tên nhóm"
              isRequired
              autoFocus
              maxLength={MAX_LENGTH}
              value={draft.name}
              error={nameError}
              onValueChange={(name) => {
                setDraft({ ...draft, name });
              }}
            />
            <TextField
              label="Đường dẫn"
              hint="Để trống để tạo từ tên."
              maxLength={MAX_LENGTH}
              value={draft.slug}
              onValueChange={(slug) => {
                setDraft({ ...draft, slug });
              }}
            />
            {problem ? <Alert>{problem}</Alert> : null}
          </form>
        ) : null}
      </Modal>
      {removed ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setRemoved(undefined);
          }}
          tone="danger"
          title={`Xóa nhóm ${removed.name}?`}
          description="Chỉ xóa được nhóm không còn sản phẩm."
          confirmLabel="Xóa nhóm"
          onConfirm={() => remove(removed)}
        />
      ) : null}
    </ListPage>
  );
};
