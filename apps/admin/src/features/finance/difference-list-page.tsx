import type { operations } from '@mu/api-client';
import { DataTable, formatVnd, type IDataTableColumn, ListPage } from '@mu/ui';
import { Link, useLoaderData, useNavigation } from 'react-router';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';

type Difference =
  operations['AdminReconciliationController_list_v1']['responses'][200]['content']['application/json'][number];

interface IKind {
  readonly label: string;
  /** What the two numbers are. */
  readonly compares: string;
  readonly record: 'order' | 'hold' | 'transfer' | 'refund' | 'product';
  readonly isStock?: boolean;
}

const KINDS: Readonly<Record<Difference['kind'], IKind>> = {
  order_deposit: {
    label: 'Tiền cọc của đơn',
    compares: 'Tiền ghi trên đơn và tiền trong sổ thanh toán',
    record: 'order',
  },
  order_collection: {
    label: 'Tiền thu của đơn',
    compares: 'Tiền ghi trên đơn và tiền trong sổ thanh toán',
    record: 'order',
  },
  order_refund: {
    label: 'Tiền hoàn của đơn',
    compares: 'Tiền đã nhận và tiền đã hoàn: hoàn nhiều hơn nhận',
    record: 'order',
  },
  hold_deposit: {
    label: 'Tiền giữ hàng',
    compares: 'Tiền ghi trên phiếu giữ và tiền trong sổ thanh toán',
    record: 'hold',
  },
  unbooked_transfer: {
    label: 'Chuyển khoản chưa vào sổ',
    compares: 'Tiền payOS báo đã nhận và tiền trong sổ thanh toán',
    record: 'transfer',
  },
  unbooked_refund: {
    label: 'Hoàn tiền chưa vào sổ',
    compares: 'Tiền đã hoàn cho khách và tiền trong sổ thanh toán',
    record: 'refund',
  },
  product_stock: {
    label: 'Tồn kho sản phẩm',
    compares: 'Số lượng theo sổ kho và số tồn của sản phẩm',
    record: 'product',
    isStock: true,
  },
  order_stock: {
    label: 'Hàng của đơn',
    compares: 'Số lượng đơn giữ và số lượng trong sổ kho',
    record: 'order',
    isStock: true,
  },
  hold_stock: {
    label: 'Hàng đang giữ',
    compares: 'Số lượng phiếu giữ và số lượng trong sổ kho',
    record: 'hold',
    isStock: true,
  },
};

const RECORDS: Readonly<Record<IKind['record'], { readonly label: string; readonly path?: (id: number) => string }>> = {
  order: { label: 'Đơn', path: (id) => `/orders/${id}` },
  hold: { label: 'Phiếu giữ' },
  transfer: { label: 'Chuyển khoản' },
  refund: { label: 'Lệnh hoàn' },
  product: { label: 'Sản phẩm', path: (id) => `/products/${id}` },
};

export const loader = async (): Promise<Difference[]> => bodyOf(await shopApi.GET('/api/v1/admin/finance/differences'));

const RecordLink = ({ record, id }: { readonly record: IKind['record']; readonly id: number }) => {
  const { label, path } = RECORDS[record];
  const text = `${label} #${id}`;
  return path ? (
    <Link to={path(id)} className="hover:underline">
      {text}
    </Link>
  ) : (
    text
  );
};

const amountText = ({ kind }: Difference, amount: number): string =>
  KINDS[kind].isStock ? `${amount} sản phẩm` : formatVnd(amount);

const COLUMNS: readonly IDataTableColumn<Difference>[] = [
  {
    key: 'kind',
    header: 'Chênh lệch',
    isEssential: true,
    className: 'min-w-56',
    render: ({ kind }) => (
      <>
        <span className="font-medium">{KINDS[kind].label}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{KINDS[kind].compares}</span>
      </>
    ),
  },
  {
    key: 'recordId',
    header: 'Hồ sơ',
    className: 'min-w-32',
    render: ({ kind, recordId, productId }) => (
      <>
        <RecordLink record={KINDS[kind].record} id={recordId} />
        {productId !== null && KINDS[kind].record !== 'product' ? (
          <span className="block text-xs">
            <RecordLink record="product" id={productId} />
          </span>
        ) : null}
      </>
    ),
  },
  {
    key: 'expected',
    header: 'Cần có',
    className: 'whitespace-nowrap',
    render: (row) => amountText(row, row.expected),
  },
  {
    key: 'actual',
    header: 'Đang có',
    className: 'whitespace-nowrap',
    render: (row) => amountText(row, row.actual),
  },
  {
    key: 'difference',
    header: 'Lệch',
    className: 'whitespace-nowrap font-semibold',
    render: (row) => {
      const gap = row.actual - row.expected;
      return `${gap > 0 ? '+' : ''}${amountText(row, gap)}`;
    },
  },
];

/** Where two records of the shop should say the same and do not. Nothing is corrected by itself. */
export const Page = () => {
  const differences = useLoaderData<typeof loader>();
  return (
    <ListPage
      title="Chênh lệch sổ sách"
      subtitle="So đơn hàng, thanh toán và kho ngay lúc mở trang; mỗi loại hiện tối đa 100 dòng cũ nhất. Trang này không tự sửa gì."
    >
      <DataTable
        columns={COLUMNS}
        data={differences}
        rowKey={({ kind, recordId, productId }) => `${kind}-${recordId}-${productId ?? ''}`}
        isLoading={useNavigation().state === 'loading'}
        emptyText="Mọi sổ sách đều khớp."
        labels={{ tableRegion: 'Chênh lệch sổ sách', recordCount: (count) => `${count} chênh lệch` }}
      />
    </ListPage>
  );
};
