import { DataTable, formatDateTime, type IDataTableColumn, type IDataTablePagination, Money } from '@mu/ui';
import { Link } from 'react-router';
import { ADJUSTMENT_REASON_LABELS } from '../../products/utils/stock-adjustment';
import { STOCK_SOURCES } from '../../stock/utils/stock-source';
import { type PartMovement, partPath } from '../utils/part';
import { CAUSES } from '../utils/part-stock';

const PART: IDataTableColumn<PartMovement> = {
  key: 'part',
  header: 'Đồ lẻ',
  isEssential: true,
  className: 'min-w-48',
  render: ({ part }) => (
    <>
      <Link to={partPath(part.id)} className="line-clamp-1 font-medium hover:underline">
        {part.name}
      </Link>
      <span className="text-xs text-muted dark:text-bodydark">{part.sku}</span>
    </>
  ),
};
const COST: IDataTableColumn<PartMovement> = {
  key: 'unitCostVnd',
  header: 'Giá vốn một món',
  className: 'whitespace-nowrap',
  render: ({ unitCostVnd }) => (unitCostVnd === null ? 'Chưa rõ' : <Money amountVnd={unitCostVnd} size="sm" />),
};
const COLUMNS: readonly IDataTableColumn<PartMovement>[] = [
  {
    key: 'createdAt',
    header: 'Thời gian',
    className: 'whitespace-nowrap',
    render: ({ createdAt }) => formatDateTime(createdAt),
  },
  {
    key: 'quantityChange',
    header: 'Thay đổi',
    isEssential: true,
    className: 'whitespace-nowrap tabular-nums',
    render: ({ quantityChange, stockBefore, stockAfter }) => (
      <>
        <strong className={quantityChange > 0 ? 'text-success' : 'text-danger'}>
          {quantityChange > 0 ? '+' : ''}
          {quantityChange}
        </strong>{' '}
        <span className="text-xs text-muted dark:text-bodydark">
          ({stockBefore} → {stockAfter})
        </span>
      </>
    ),
  },
  {
    key: 'cause',
    header: 'Lý do',
    isEssential: true,
    className: 'min-w-44',
    render: ({ cause, causeId, reason, source, location }) =>
      [
        cause === 'order' ? `Đơn #${causeId}` : CAUSES[cause],
        reason && ADJUSTMENT_REASON_LABELS[reason],
        source && STOCK_SOURCES[source],
        location,
      ]
        .filter(Boolean)
        .join(' · '),
  },
  { key: 'note', header: 'Ghi chú', className: 'min-w-32', render: ({ note }) => note ?? '' },
  {
    key: 'actorName',
    header: 'Người thực hiện',
    className: 'whitespace-nowrap',
    render: ({ actorName }) => actorName ?? 'Hệ thống',
  },
];

interface IMovementTableProps {
  readonly movements: readonly PartMovement[];
  readonly hasParts?: boolean;
  readonly canSeeCosts: boolean;
  readonly isLoading?: boolean;
  readonly pagination?: IDataTablePagination;
  readonly onPageChange?: (page: number) => void;
}

/** Every change of the stock with its reason and the person behind it. */
export const MovementTable = ({
  movements,
  hasParts = false,
  canSeeCosts,
  isLoading = false,
  pagination,
  onPageChange,
}: IMovementTableProps) => (
  <DataTable
    columns={[...(hasParts ? [PART] : []), ...COLUMNS, ...(canSeeCosts ? [COST] : [])]}
    data={movements}
    rowKey={({ id }) => id}
    isLoading={isLoading}
    emptyText="Chưa có lần nhập xuất nào."
    pagination={pagination}
    onPageChange={onPageChange}
    labels={{ tableRegion: 'Lịch sử nhập xuất đồ lẻ', recordCount: (count) => `${count} lần` }}
  />
);
