import { Button, DataTable, formatDate, type IDataTableColumn, Money, StatusBadge } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { CHANNEL_LABELS, orderCode, orderPath, STATUS_LABELS } from '../../orders/utils/order';
import { type BookedOrder, type BookedOrderPage, PER_PAGE } from '../utils/finance-query';
import { ReviewModal } from './review-modal';

const COLUMNS: readonly IDataTableColumn<BookedOrder>[] = [
  {
    key: 'id',
    header: 'Đơn hàng',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ id, createdAt, salesChannel }) => (
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <Link to={orderPath(id)} className="font-medium after:absolute after:inset-0 hover:underline">
          {orderCode(id)}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">
          {formatDate(createdAt)} · {CHANNEL_LABELS[salesChannel]}
        </span>
      </div>
    ),
  },
  { key: 'recipientName', header: 'Khách hàng', render: ({ recipientName }) => recipientName },
  {
    key: 'subtotalVnd',
    header: 'Tiền hàng',
    className: 'whitespace-nowrap',
    render: ({ subtotalVnd, discountVnd }) => (
      <>
        <Money amountVnd={subtotalVnd} size="sm" />
        {discountVnd > 0 ? (
          <span className="block text-xs text-muted dark:text-bodydark">
            giảm <Money amountVnd={discountVnd} size="sm" />
          </span>
        ) : null}
      </>
    ),
  },
  { key: 'status', header: 'Trạng thái', render: ({ status }) => STATUS_LABELS[status] },
  {
    key: 'review',
    header: 'Giá vốn và chi phí',
    isEssential: true,
    render: ({ review }) => (
      <StatusBadge
        status={review?.costsReviewed ? 'settled' : 'warning'}
        label={review?.costsReviewed ? 'Đã rà soát' : review ? 'Chưa đủ dữ liệu' : 'Chưa đối soát'}
      />
    ),
  },
];

interface IOrderReviewsTabProps {
  readonly orders: BookedOrderPage;
  readonly isLoading: boolean;
  readonly toolbar?: ReactNode;
  readonly onPageChange: (page: number) => void;
  readonly onSaved: () => Promise<void>;
}

/** The orders placed in the period, and whether their costs are known. */
export const OrderReviewsTab = ({ orders, isLoading, toolbar, onPageChange, onSaved }: IOrderReviewsTabProps) => {
  const container = useRef<HTMLDivElement>(null);
  const [reviewedId, setReviewedId] = useState<number>();

  useReturnFocus(reviewedId !== undefined, container);
  const { items, page, total } = orders;
  const actions: IDataTableColumn<BookedOrder> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    render: ({ id }) => (
      <Button
        size="sm"
        variant="secondary"
        aria-label={`Đối soát ${orderCode(id)}`}
        onClick={() => {
          setReviewedId(id);
        }}
      >
        Đối soát
      </Button>
    ),
  };
  return (
    <div ref={container}>
      <DataTable
        columns={[...COLUMNS, actions]}
        data={items}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        actions={toolbar}
        emptyText="Không có đơn nào đặt trong kỳ này."
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={onPageChange}
        storageKey="admin-order-reviews"
        labels={{ tableRegion: 'Đơn hàng cần đối soát', recordCount: (count) => `${count} đơn hàng` }}
      />
      {reviewedId !== undefined ? (
        <ReviewModal
          orderId={reviewedId}
          onSaved={onSaved}
          onClose={() => {
            setReviewedId(undefined);
          }}
        />
      ) : null}
    </div>
  );
};
