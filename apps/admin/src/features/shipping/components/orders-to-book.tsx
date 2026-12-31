import { Button, FormPageSection, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import { orderPath } from '../../orders/utils/order';
import { bookingOf, loadDelivery, parcelsToBook } from '../utils/delivery';
import { bookWaybill } from '../utils/delivery-writes';

interface IWaitingOrder {
  readonly orderId: number;
  readonly orderCode: string;
  readonly isPlanned: boolean;
  readonly isOnItsWay: boolean;
  readonly missingParcels: number;
  readonly recipientName: string;
  readonly address: string;
}

interface IOrdersToBookProps {
  readonly orders: readonly IWaitingOrder[];
  readonly onChanged: () => Promise<void>;
}

/** Paid orders that still need a waybill, so that none is forgotten at the end of the day. */
export const OrdersToBook = ({ orders, onChanged }: IOrdersToBookProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const section = useRef<HTMLElement>(null);
  const [booking, setBooking] = useState<IWaitingOrder>();
  const alert = problem && booking ? <Alert>{`Đơn ${booking.orderCode} · ${problem}`}</Alert> : null;
  if (orders.length === 0) return alert;

  const book = async (order: IWaitingOrder): Promise<void> => {
    const { orderId, orderCode, isOnItsWay } = order;
    const { isDone } = await write(async () => {
      setBooking(order);
      try {
        const delivery = await loadDelivery(orderId);
        for (const parcelIndex of parcelsToBook(delivery, isOnItsWay)) {
          const requestKey = headersFor(bookingOf(delivery, orderId, parcelIndex))['idempotency-key'];
          await bookWaybill(orderId, { parcelIndex, requestKey });
        }
      } finally {
        await onChanged().catch(() => undefined);
      }
    });
    focusWhenLost(section);
    if (isDone) notify({ tone: 'success', title: `Đã tạo vận đơn cho ${orderCode}.` });
  };

  return (
    <FormPageSection
      ref={section}
      className="border-l-4 border-l-warning p-4 sm:p-5"
      title={`${orders.length} đơn đã trả trước nhưng chưa đủ vận đơn`}
      description="Hệ thống tự thử lại với đơn đã xác nhận mà chưa gửi kiện nào. Bạn cũng có thể tạo ngay tại đây."
    >
      {alert}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {orders.map((order) => {
          const { orderId, orderCode, isPlanned, isOnItsWay, missingParcels, recipientName, address } = order;
          return (
            <li key={orderId} className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 grow basis-48">
                <Link to={orderPath(orderId)} className="font-medium underline">
                  {orderCode}
                </Link>{' '}
                · {recipientName}
                <p className="text-muted wrap-anywhere dark:text-bodydark">
                  {address}
                  {missingParcels > 1 ? ` · ${missingParcels} kiện` : ''}
                </p>
                {isOnItsWay ? (
                  <p className="text-danger">Các kiện khác đã gửi, còn thiếu {missingParcels} kiện.</p>
                ) : null}
              </div>
              {isPlanned ? (
                <Button
                  size="sm"
                  aria-label={`Tạo vận đơn cho ${orderCode}`}
                  isLoading={isBusy && booking?.orderId === orderId}
                  disabled={isBusy}
                  onClick={() => void book(order)}
                >
                  Tạo vận đơn
                </Button>
              ) : (
                <Button asChild size="sm" variant="secondary">
                  <Link to={orderPath(orderId)}>Đo kiện ở trang đơn</Link>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </FormPageSection>
  );
};
