import { Button, FormPageSection, useToast } from '@mu/ui';
import { useRef } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { useRescueFocus } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import { awaitsUpfront, hasOpenCancelRequest, type Order } from '../../orders/utils/order';
import { bookingOf, type Delivery, parcelsToBook, waybillOf } from '../utils/delivery';
import { bookWaybill, refreshTracking } from '../utils/delivery-writes';
import { MeasuredBooking } from './measured-booking';
import { PackagePlanPart } from './package-plan';
import { WaybillCard } from './waybill-card';

interface IDeliverySectionProps {
  readonly order: Order;
  readonly delivery: Delivery;
  readonly canManage: boolean;
  readonly onChanged: () => Promise<void>;
}

/** The parcels of an order a courier brings: how they are packed, and the waybill of each. */
export const DeliverySection = ({ order, delivery, canManage, onChanged }: IDeliverySectionProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const refreshing = useWrite();
  const section = useRef<HTMLElement>(null);
  const { plan, shipments } = delivery;
  const isOrderOpen = order.status === 'PROCESSING';
  const isOnItsWay = order.status === 'SHIPPED';
  const missing = isOrderOpen || isOnItsWay ? parcelsToBook(delivery, isOnItsWay) : [];
  const canBook = missing.length > 0 && !awaitsUpfront(order) && !hasOpenCancelRequest(order);
  const isUnderway = shipments.some(
    ({ mode, status }) => mode === 'live' && !['DELIVERED', 'RETURNED', 'CANCELLED'].includes(status),
  );
  const isAnyBusy = isBusy || refreshing.isBusy;
  const shownProblem = problem ?? refreshing.problem;
  const armFocus = useRescueFocus(section, `${order.status}:${shipments.length}:${plan?.version ?? ''}`);

  const handleChanged = async (): Promise<void> => {
    armFocus();
    await onChanged();
  };

  /** One parcel after the other: a refusal leaves the waybills made before it as they are. */
  const bookAll = async (): Promise<void> => {
    if (refreshing.isBusy) return;
    refreshing.clearProblem();
    const { isDone } = await write(async () => {
      try {
        for (const parcelIndex of missing) {
          const requestKey = headersFor(bookingOf(delivery, order.id, parcelIndex))['idempotency-key'];
          await bookWaybill(order.id, { parcelIndex, requestKey });
        }
      } finally {
        // Also after a refusal: earlier parcels may have theirs, or a carrier did not answer.
        await handleChanged().catch(() => undefined);
      }
    });
    if (isDone) notify({ tone: 'success', title: `Đã tạo ${missing.length} vận đơn.` });
  };

  const refresh = async (): Promise<void> => {
    if (isBusy) return;
    clearProblem();
    await refreshing.write(async () => {
      await refreshTracking(order.id);
      await handleChanged();
      notify({ tone: 'success', title: 'Đã hỏi lại các hãng. Mỗi vận đơn được hỏi nhiều nhất một lần mỗi phút.' });
    });
  };

  if (!isOrderOpen && shipments.length === 0) return null;
  return (
    <FormPageSection
      ref={section}
      title="Giao hàng"
      actions={
        isUnderway ? (
          <Button
            size="sm"
            variant="secondary"
            isLoading={refreshing.isBusy}
            disabled={isAnyBusy}
            onClick={() => void refresh()}
          >
            Cập nhật hành trình
          </Button>
        ) : undefined
      }
    >
      {plan ? (
        <PackagePlanPart
          key={plan.version}
          orderId={order.id}
          delivery={delivery}
          stored={plan}
          isOrderOpen={isOrderOpen}
          onChanged={handleChanged}
        />
      ) : null}
      {missing.length > 0 && !canBook ? (
        <Alert tone="info">
          {awaitsUpfront(order)
            ? 'Vận đơn được tạo sau khi khách chuyển khoản trước.'
            : 'Hãy trả lời yêu cầu hủy của khách trước khi tạo vận đơn.'}
        </Alert>
      ) : null}
      {isOnItsWay && canBook ? (
        <Alert tone="warning">
          Các kiện khác đã gửi, còn {missing.length} kiện chưa có vận đơn. Đơn chỉ hoàn tất khi mọi kiện đã giao.
        </Alert>
      ) : null}
      {canBook && plan ? (
        <div className="space-y-2">
          <Button isLoading={isBusy} disabled={isAnyBusy} onClick={() => void bookAll()}>
            Tạo vận đơn cho {missing.length} kiện
          </Button>
          <p className="text-sm text-muted dark:text-bodydark">
            {isOrderOpen ? 'Tạo vận đơn cũng xác nhận đơn hàng. ' : ''}Với vận đơn thật, hãng sẽ tới kho lấy hàng.
          </p>
        </div>
      ) : null}
      {shownProblem ? <Alert>{shownProblem}</Alert> : null}
      {canBook
        ? missing.map((parcelIndex) => {
            const booking = (
              <MeasuredBooking
                orderId={order.id}
                parcelIndex={parcelIndex}
                parcel={plan?.plan.parcels.find(({ index }) => index === parcelIndex)}
                onChanged={handleChanged}
              />
            );
            return plan ? (
              <details key={parcelIndex} className="text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">
                  Kiện {parcelIndex}: đo lại hoặc chọn hãng khác
                </summary>
                {booking}
              </details>
            ) : (
              <div key={parcelIndex} className="space-y-4">
                <p className="text-sm">Đơn này chưa có phương án đóng gói. Hãy đo kiện hàng để tạo vận đơn.</p>
                {booking}
              </div>
            );
          })
        : null}
      {shipments.length > 0 ? (
        <ul className="space-y-4">
          {shipments.map((waybill) => (
            <WaybillCard
              key={waybill.id}
              orderId={order.id}
              waybill={waybill}
              canManage={canManage && waybillOf(delivery, waybill.parcelIndex)?.id === waybill.id}
              onChanged={handleChanged}
            />
          ))}
        </ul>
      ) : null}
    </FormPageSection>
  );
};
