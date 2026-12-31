import { DataTable, formatDateTime, type IDataTableColumn, ListPage, Modal, Money } from '@mu/ui';
import { useRef, useState } from 'react';
import { useLoaderData, useNavigation, useOutletContext, useRevalidator, useSearchParams } from 'react-router';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import type { IAdminSession } from '../../session/utils/session';
import { IMPORTS_PER_PAGE, loadStockPage, type StockImport } from '../utils/stock-import';
import { originOf } from '../utils/stock-source';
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
  const { imports, suppliers } = useLoaderData<typeof loadStockPage>();
  const { role } = useOutletContext<IAdminSession>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const pageContainer = useRef<HTMLDivElement>(null);
  const isLoading = useNavigation().state === 'loading';
  const [opened, setOpened] = useState<StockImport>();
  const { items, page, total } = imports;

  useReturnFocus(opened !== undefined, pageContainer);

  return (
    <ListPage ref={pageContainer} title="Nhập kho" contentClassName="flex flex-col gap-6">
      {role === 'ADMIN' ? <StockImportForm suppliers={suppliers} onReceived={revalidate} /> : null}
      <DataTable
        title="Lịch sử nhập kho"
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Chưa có phiếu nhập kho nào. Các phiếu nhập hàng từ nhà cung cấp sẽ hiện tại đây."
        onRowClick={setOpened}
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / IMPORTS_PER_PAGE)) }}
        onPageChange={(next) => {
          setSearch(next > 1 ? { page: String(next) } : {}, { preventScrollReset: true });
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
          <div className="flex flex-col gap-4 text-sm">
            {opened.note ? <p>Ghi chú: {opened.note}</p> : null}
            <ul className="divide-y divide-ivory-line dark:divide-strokedark">
              {opened.items.map(({ productId, name, sku, quantity, importPriceVnd }) => (
                <li key={productId} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
                  <span>
                    {name} <span className="text-muted dark:text-bodydark">· {sku}</span>
                  </span>
                  <span className="tabular-nums">
                    {quantity} chiếc × <Money amountVnd={importPriceVnd} size="sm" />
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-right text-base font-semibold">
              Tổng giá trị: <Money amountVnd={opened.totalCostVnd} />
            </p>
          </div>
        </Modal>
      ) : null}
    </ListPage>
  );
};
