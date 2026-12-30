import {
  Button,
  ConfirmDialog,
  DataTable,
  Icon,
  IconButton,
  type IDataTableColumn,
  ListPage,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { CategoryModal } from '../components/category-modal';
import { depthOf, loadPartCategories, type PartCategory } from '../utils/part';

/** Tailwind reads whole class names only. */
const INDENTS = ['', 'pl-6', 'pl-12', 'pl-18'] as const;

export { loadPartCategories as loader };

export const Page = () => {
  const categories = useLoaderData<typeof loadPartCategories>();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const [edited, setEdited] = useState<{ readonly category?: PartCategory; readonly parentId?: number }>();
  const [removed, setRemoved] = useState<PartCategory>();

  const siblingsOf = ({ parentId }: PartCategory): readonly PartCategory[] =>
    categories.filter((category) => category.parentId === parentId);

  const move = async (category: PartCategory, step: -1 | 1): Promise<void> => {
    const ids = siblingsOf(category).map(({ id }) => id);
    const from = ids.indexOf(category.id);
    const other = ids[from + step];
    if (other === undefined) return;
    const categoryIds = ids.map((id) => (id === other ? category.id : id === category.id ? other : id));
    await write(async () => {
      const body = { parentId: category.parentId, categoryIds };
      assertDone(await shopApi.PUT('/api/v1/admin/part-categories/order', { body }));
      await revalidate();
    });
  };

  const remove = async ({ id, name }: PartCategory): Promise<void> => {
    const { isDone } = await write(async () => {
      const params = { path: { categoryId: id } };
      assertDone(await shopApi.DELETE('/api/v1/admin/part-categories/{categoryId}', { params }));
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: `Đã xóa ${name}.` });
  };

  const columns: readonly IDataTableColumn<PartCategory>[] = [
    {
      key: 'name',
      header: 'Danh mục',
      isEssential: true,
      className: 'min-w-56',
      render: (category) => (
        <span className={`flex items-center gap-2 ${INDENTS[Math.min(depthOf(categories, category), 3)] ?? ''}`}>
          <span className={category.parentId === null ? 'font-semibold' : ''}>{category.name}</span>
          {category.isActive ? null : <StatusBadge size="sm" status="paused" label="Đang ẩn" />}
        </span>
      ),
    },
    { key: 'code', header: 'Mã', className: 'whitespace-nowrap' },
    { key: 'partCount', header: 'Số đồ lẻ', className: 'tabular-nums' },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: (category) => {
        const siblings = siblingsOf(category);
        return (
          <div className="flex justify-end gap-1">
            <IconButton
              aria-label={`Đưa ${category.name} lên`}
              disabled={isBusy || siblings[0]?.id === category.id}
              onClick={() => {
                void move(category, -1);
              }}
            >
              <Icon name="chevron-up" size={16} />
            </IconButton>
            <IconButton
              aria-label={`Đưa ${category.name} xuống`}
              disabled={isBusy || siblings.at(-1)?.id === category.id}
              onClick={() => {
                void move(category, 1);
              }}
            >
              <Icon name="chevron-down" size={16} />
            </IconButton>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Thêm danh mục trong ${category.name}`}
              onClick={() => {
                clearProblem();
                setEdited({ parentId: category.id });
              }}
            >
              Thêm con
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Sửa ${category.name}`}
              onClick={() => {
                clearProblem();
                setEdited({ category });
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
        );
      },
    },
  ];

  return (
    <ListPage
      isFitted
      title="Danh mục đồ lẻ"
      actions={
        <Button
          onClick={() => {
            clearProblem();
            setEdited({});
          }}
        >
          Thêm danh mục
        </Button>
      }
      banner={problem ? <Alert>{problem}</Alert> : undefined}
    >
      <DataTable
        columns={columns}
        data={categories}
        rowKey={({ id }) => id}
        emptyText="Chưa có danh mục nào."
        labels={{ tableRegion: 'Các danh mục đồ lẻ', recordCount: (count) => `${count} danh mục` }}
      />
      {edited ? (
        <CategoryModal
          {...edited}
          categories={categories}
          onClose={() => {
            setEdited(undefined);
          }}
          onSaved={revalidate}
        />
      ) : null}
      {removed ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setRemoved(undefined);
          }}
          tone="danger"
          title={`Xóa danh mục ${removed.name}?`}
          description="Chỉ xóa được danh mục chưa có đồ lẻ và không có danh mục con. Nếu đã dùng, hãy ẩn."
          confirmLabel="Xóa danh mục"
          onConfirm={() => remove(removed)}
        />
      ) : null}
    </ListPage>
  );
};
