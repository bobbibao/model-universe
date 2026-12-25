import {
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  type IDataTableColumn,
  ListPage,
  SearchBox,
  Select,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import {
  type ISupplierQuery,
  isSortKey,
  loadSuppliers,
  PER_PAGE,
  STATUS_OPTIONS,
  type Supplier,
  supplierSearch,
  type SupplierStatusFilter,
  toSortState,
} from '../utils/supplier';
import { SupplierModal } from '../components/supplier-modal';
import { removeSupplier } from '../utils/supplier-writes';

export const loader = ({ request }: LoaderFunctionArgs) => loadSuppliers(request.url);

export const Page = () => {
  const { query, suppliers } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const isLoading = useNavigation().state === 'loading';
  const { write, problem, clearProblem } = useWrite();
  const [modalTarget, setModalTarget] = useState<Supplier | null | undefined>();
  const [removed, setRemoved] = useState<Supplier>();

  const show = (changes: Partial<ISupplierQuery>): void => {
    setSearch(supplierSearch({ ...query, page: 1, ...changes }));
  };

  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const remove = async (supplier: Supplier): Promise<void> => {
    const { isDone } = await write(async () => {
      await removeSupplier(supplier.id);
      await revalidate();
    });
    if (isDone) notify({ tone: 'success', title: `Đã xóa nhà cung cấp ${supplier.name}.` });
  };

  const columns: readonly IDataTableColumn<Supplier>[] = [
    { key: 'id', header: 'ID', isSortable: true, className: 'tabular-nums whitespace-nowrap' },
    { key: 'name', header: 'Tên', isSortable: true, isEssential: true, className: 'min-w-48 font-medium' },
    { key: 'contactName', header: 'Người liên hệ', isSortable: true, render: ({ contactName }) => contactName ?? '—' },
    { key: 'contactPhone', header: 'Số điện thoại', render: ({ contactPhone }) => contactPhone ?? '—' },
    { key: 'contactEmail', header: 'Email', render: ({ contactEmail }) => contactEmail ?? '—' },
    {
      key: 'isActive',
      header: 'Trạng thái',
      isEssential: true,
      render: ({ isActive }) => (
        <StatusBadge status={isActive ? 'active' : 'cancelled'} label={isActive ? 'Đang hợp tác' : 'Ngừng hợp tác'} />
      ),
    },
    {
      key: 'website',
      header: 'Website',
      render: ({ website }) =>
        website ? (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand hover:underline"
          >
            Truy cập
          </a>
        ) : (
          '—'
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Thao tác</span>,
      isEssential: true,
      render: (supplier) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sửa ${supplier.name}`}
            onClick={() => {
              clearProblem();
              setModalTarget(supplier);
            }}
          >
            Sửa
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger"
            aria-label={`Xóa ${supplier.name}`}
            onClick={() => {
              clearProblem();
              setRemoved(supplier);
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];

  const { items, page, total } = suppliers;

  return (
    <ListPage
      title="Nhà cung cấp"
      subtitle={`${total} nhà cung cấp`}
      actions={
        <Button
          onClick={() => {
            clearProblem();
            setModalTarget(null);
          }}
        >
          Thêm nhà cung cấp
        </Button>
      }
      banner={problem ? <Alert>{problem}</Alert> : undefined}
      filters={
        <FilterBar className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent">
          <SearchBox
            aria-label="Tìm nhà cung cấp"
            placeholder="Tìm theo tên, người liên hệ..."
            className="sm:w-64"
            value={text}
            onValueChange={setText}
          />
          <Select
            aria-label="Trạng thái"
            className="sm:w-48"
            value={query.status}
            options={STATUS_OPTIONS}
            onValueChange={(value) => {
              show({ status: value as SupplierStatusFilter });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={columns}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có nhà cung cấp nào."
        sort={toSortState(query)}
        onSortChange={({ key, direction }) => {
          if (isSortKey(key)) show({ sort: key, direction });
        }}
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-suppliers"
        labels={{ tableRegion: 'Danh sách nhà cung cấp', recordCount: (count) => `${count} nhà cung cấp` }}
      />
      {modalTarget !== undefined ? (
        <SupplierModal
          key={modalTarget ? modalTarget.id : 'new'}
          supplier={modalTarget}
          onClose={() => {
            setModalTarget(undefined);
          }}
          onSaved={async () => {
            await revalidate();
          }}
        />
      ) : null}
      {removed ? (
        <ConfirmDialog
          isOpen
          onOpenChange={() => {
            setRemoved(undefined);
          }}
          tone="danger"
          title={`Xóa nhà cung cấp ${removed.name}?`}
          description="Nhà cung cấp đang có sản phẩm hoặc phiếu nhập kho chỉ có thể chuyển sang trạng thái ngừng hợp tác."
          confirmLabel="Xóa nhà cung cấp"
          onConfirm={() => remove(removed)}
        />
      ) : null}
    </ListPage>
  );
};
