import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import { Money } from '../../atoms/money';
import { DataTable, type IDataTableColumn, type IDataTableSortState } from './data-table';

interface IOrderRow {
  readonly id: string;
  readonly customer: string;
  readonly kit: string;
  readonly totalVnd: number;
  readonly status: 'paid' | 'pending' | 'shipped';
}

const SAMPLE_ORDERS: readonly IOrderRow[] = [
  { id: 'MU-2041', customer: 'Nguyen Minh', kit: 'RG 1/144 Hi-Nu Gundam', totalVnd: 1290000, status: 'paid' },
  { id: 'MU-2042', customer: 'Tran Anh', kit: 'MG 1/100 Barbatos', totalVnd: 1180000, status: 'shipped' },
  { id: 'MU-2043', customer: 'Le Hoang', kit: 'HGUC 1/144 Kshatriya', totalVnd: 1450000, status: 'pending' },
  { id: 'MU-2044', customer: 'Pham Linh', kit: 'PG 1/60 Unleashed RX-78-2', totalVnd: 6850000, status: 'paid' },
];

const ORDER_COLUMNS: readonly IDataTableColumn<IOrderRow>[] = [
  { key: 'id', header: 'Order', isSortable: true, isEssential: true },
  { key: 'customer', header: 'Customer', isSortable: true },
  { key: 'kit', header: 'Kit' },
  {
    key: 'totalVnd',
    header: 'Total',
    isSortable: true,
    render: (row) => <Money amountVnd={row.totalVnd} />,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => (
      <Badge tone={row.status === 'paid' ? 'brand' : row.status === 'shipped' ? 'info' : 'warning'}>{row.status}</Badge>
    ),
  },
];

const meta = {
  title: 'Organisms/DataTable',
  component: DataTable<IOrderRow>,
  tags: ['autodocs'],
  args: {
    columns: ORDER_COLUMNS,
    data: SAMPLE_ORDERS,
    rowKey: (row) => row.id,
  },
} satisfies Meta<typeof DataTable<IOrderRow>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClientSorted: Story = {
  render: () => (
    <DataTable
      title="Recent orders"
      actions={<Button size="sm">Create order</Button>}
      columns={ORDER_COLUMNS}
      data={SAMPLE_ORDERS}
      rowKey={(row) => row.id}
      onRowClick={() => undefined}
    />
  ),
};

const ServerDrivenDemo = (): JSX.Element => {
  const [sort, setSort] = useState<IDataTableSortState>({ key: 'totalVnd', direction: 'desc' });
  const [page, setPage] = useState(1);

  const sorted = [...SAMPLE_ORDERS].sort((left, right) => {
    const multiplier = sort.direction === 'asc' ? 1 : -1;
    if (sort.key === 'totalVnd') {
      return (left.totalVnd - right.totalVnd) * multiplier;
    }
    return left.id.localeCompare(right.id) * multiplier;
  });

  return (
    <DataTable
      title="Orders (server-driven)"
      shouldMergeToolbar
      actions={
        <Button variant="secondary" size="sm">
          Export
        </Button>
      }
      columns={ORDER_COLUMNS}
      data={sorted}
      rowKey={(row) => row.id}
      sort={sort}
      onSortChange={setSort}
      pagination={{ page, totalPages: 4, total: 16 }}
      onPageChange={setPage}
    />
  );
};

export const ServerDrivenWithPagination: Story = {
  render: () => <ServerDrivenDemo />,
};

export const LoadingState: Story = {
  render: () => (
    <DataTable
      title="Orders"
      columns={ORDER_COLUMNS}
      data={[]}
      rowKey={(row) => row.id}
      isLoading
      onPageChange={() => undefined}
    />
  ),
};

export const EmptyState: Story = {
  render: () => (
    <DataTable
      title="Orders"
      columns={ORDER_COLUMNS}
      data={[]}
      rowKey={(row) => row.id}
      emptyText="No orders match the current filter."
    />
  ),
};
