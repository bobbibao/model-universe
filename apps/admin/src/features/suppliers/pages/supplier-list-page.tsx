import {
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  type IDataTableColumn,
  ListPage,
  Select,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';
import {
  fetchSuppliers,
  type ISupplierQuery,
  isSortKey,
  readSupplierQuery,
  STATUS_OPTIONS,
  type Supplier,
  supplierSearch,
  type SupplierStatusFilter,
  toSortState,
} from '../utils/supplier';
import { SupplierModal } from '../components/supplier-modal';
import { removeSupplier } from '../utils/supplier-writes';

export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const { notify } = useToast();
  const { write, problem, clearProblem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [modalTarget, setModalTarget] = useState<Supplier | null | undefined>();
  const [removed, setRemoved] = useState<Supplier>();

  const query = readSupplierQuery(search);
  const show = (changes: Partial<ISupplierQuery>, replace = false): void => {
    setSearch(supplierSearch({ ...query, page: 1, ...changes }), { replace: replace || 'q' in changes });
  };

  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const {
    data: suppliers,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page: query.page,
    queryKey: JSON.stringify({ q: query.q, status: query.status, sort: query.sort, direction: query.direction }),
    onPageChange: (page) => {
      show({ page }, true);
    },
    load: (page, perPage) => fetchSuppliers({ ...query, page }, perPage),
  });

  const remove = async (supplier: Supplier): Promise<void> => {
    const { isDone } = await write(async () => {
      await removeSupplier(supplier.id);
      await reload();
    });
    if (isDone) notify({ tone: 'success', title: `Đã xóa nhà cung cấp ${supplier.name}.` });
  };

  const columns: readonly IDataTableColumn<Supplier>[] = [
    { key: 'id', header: 'Mã', isSortable: true, className: 'tabular-nums whitespace-nowrap' },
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

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Nhà cung cấp"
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
      banner={
        problem || loadProblem ? (
          <div className="space-y-2">
            {problem ? <Alert>{problem}</Alert> : null}
            {loadProblem ? (
              <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
                {loadProblem}
              </LoadProblem>
            ) : null}
          </div>
        ) : undefined
      }
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm theo tên, người liên hệ…"
          isSearchLoading={isLoading}
        >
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
        data={suppliers?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText='Chưa có nhà cung cấp nào. Bấm "Thêm nhà cung cấp" để tạo mới.'
        sort={toSortState(query)}
        onSortChange={({ key, direction }) => {
          if (isSortKey(key)) show({ sort: key, direction });
        }}
        pagination={suppliers ? paginationOf(suppliers) : undefined}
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
          onSaved={reload}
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
