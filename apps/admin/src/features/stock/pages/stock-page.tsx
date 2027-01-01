import { Button, DataTable, formatDateTime, type IDataTableColumn, ListPage, Modal, Money, Select } from '@mu/ui';
import { useRef, useState } from 'react';
import {
  useLoaderData,
  useLocation,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Facts } from '../../../components/display/facts';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import type { IAdminSession } from '../../session/utils/session';
import { IMPORTS_PER_PAGE, loadStockPage, type StockImport } from '../utils/stock-import';
import { originOf } from '../utils/stock-source';
import { ProductPicker } from '../../products/components/product-picker';
import { ReceiptLines } from '../components/receipt-lines';
import { StockImportForm } from '../components/stock-import-form';

const COLUMNS: readonly IDataTableColumn<StockImport>[] = [
  { key: 'id', header: 'Mã phiếu', render: ({ id }) => `#${id}` },
  {
    key: 'createdAt',
    header: 'Ngày nhập',
    className: 'whitespace-nowrap',
    render: ({ createdAt }) => formatDateTime(createdAt),
  },
  { key: 'supplier', header: 'Nhà cung cấp / nguồn', className: 'whitespace-nowrap', render: originOf },
  {
    key: 'items',
    header: 'Sản phẩm / Số lượng',
    render: ({ items }) => `${items.length} / ${items.reduce((sum, { quantity }) => sum + quantity, 0)}`,
  },
  {
    key: 'totalCostVnd',
    header: 'Tổng giá trị',
    render: ({ totalCostVnd }) => <Money amountVnd={totalCostVnd} size="sm" />,
  },
  {
    key: 'createdByName',
    header: 'Người nhập',
    className: 'whitespace-nowrap',
    render: ({ createdByName }) => createdByName ?? 'Không rõ',
  },
];

export { loadStockPage as loader };

/** Staff read the receipts; an admin takes goods in. */
export const Page = () => {
  const { imports, suppliers, productId, supplierId } = useLoaderData<typeof loadStockPage>();
  const { role } = useOutletContext<IAdminSession>();
  const [search, setSearch] = useSearchParams();
  const { pathname } = useLocation();
  const { state, location: coming } = useNavigation();
  const { revalidate } = useRevalidator();
  const pageContainer = useRef<HTMLDivElement>(null);
  const isLoading = state === 'loading';
  const [opened, setOpened] = useState<StockImport>();
  const { items, page, total } = imports;
  const selectedProduct = items.flatMap(({ items: lines }) => lines).find((line) => line.productId === productId);
  /** From what was asked last, also while that still loads: two quick choices both count. */
  const ask = (changes: Readonly<Record<string, string>>): void => {
    const next = new URLSearchParams(coming?.pathname === pathname ? coming.search : search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearch(next, { preventScrollReset: true });
  };
  const setFilter = (key: 'productId' | 'supplierId', value: string): void => {
    ask({ [key]: value, page: '' });
  };

  useReturnFocus(opened !== undefined, pageContainer);

  return (
    <ListPage ref={pageContainer} title="Nhập kho" contentClassName="flex flex-col gap-6">
      {/* One form in one place of the tree, so that a filter of the history keeps what is filled in. */}
      {role === 'ADMIN' ? (
        <div className={productId === undefined ? undefined : 'order-last'}>
          <StockImportForm suppliers={suppliers} onReceived={revalidate} />
        </div>
      ) : null}
      <div className="grid items-start gap-3 rounded-mist bg-surface p-5 sm:grid-cols-2 sm:p-6">
        <div className="grid gap-2">
          <ProductPicker
            label="Lọc lịch sử theo sản phẩm"
            onPick={({ id }) => {
              setFilter('productId', String(id));
            }}
          />
          {productId === undefined ? null : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">
                {selectedProduct ? `${selectedProduct.name} · ${selectedProduct.sku}` : `Sản phẩm #${productId}`}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFilter('productId', '');
                }}
              >
                Bỏ lọc sản phẩm
              </Button>
            </div>
          )}
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-medium">Nhà cung cấp</p>
          <Select
            aria-label="Lọc theo nhà cung cấp"
            value={supplierId === undefined ? 'all' : String(supplierId)}
            options={[
              { value: 'all', label: 'Tất cả nhà cung cấp' },
              ...suppliers.map(({ id, name }) => ({ value: String(id), label: name })),
            ]}
            onValueChange={(value) => {
              setFilter('supplierId', value === 'all' ? '' : value);
            }}
          />
        </div>
      </div>
      <DataTable
        title="Lịch sử nhập kho"
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText={
          productId !== undefined || supplierId !== undefined
            ? 'Không có phiếu nhập khớp bộ lọc.'
            : 'Chưa có phiếu nhập kho.'
        }
        onRowClick={setOpened}
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / IMPORTS_PER_PAGE)) }}
        onPageChange={(next) => {
          ask({ page: next > 1 ? String(next) : '' });
        }}
        labels={{ recordCount: (count) => `${count} phiếu`, openRecord: (id) => `Mở phiếu nhập ${id}` }}
      />
      {opened ? (
        <Modal
          isOpen
          size="lg"
          onOpenChange={() => {
            setOpened(undefined);
          }}
          title={`Phiếu nhập #${opened.id}`}
          description={`${originOf(opened)} · ${formatDateTime(opened.createdAt)}`}
        >
          <div className="space-y-4 text-sm">
            <Facts
              facts={[
                ['Người nhập', opened.createdByName ?? 'Không rõ'],
                ['Ghi chú', opened.note],
              ]}
            />
            <ReceiptLines
              items={opened.items}
              totalCostVnd={opened.totalCostVnd}
              focusProductId={productId}
              canOpenProduct
            />
          </div>
        </Modal>
      ) : null}
    </ListPage>
  );
};
