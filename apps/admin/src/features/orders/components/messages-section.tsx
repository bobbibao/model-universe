import type { operations } from '@mu/api-client';
import { Button, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Trail } from '../../../components/display/trail';
import { Alert } from '../../../components/feedback/alert';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { MessageStates } from '../../alerts/components/message-states';

type OrderMessages =
  operations['AdminNotificationsController_listOfOrder_v1']['responses'][200]['content']['application/json'];

export const loadMessages = async (orderId: number): Promise<OrderMessages> =>
  bodyOf(await shopApi.GET('/api/v1/admin/notifications/orders/{orderId}', { params: { path: { orderId } } }));

const SHOWN = 5;
/** What a customer is told about an order; the titles are those of the inbox. */
const KIND_LABELS: Readonly<Record<string, string>> = {
  order_confirmed: 'Đặt hàng thành công',
  order_cancelled: 'Đơn hàng đã được hủy',
  order_cancel_rejected: 'Yêu cầu hủy đơn chưa được chấp nhận',
  order_shipped: 'Đơn hàng đang được giao',
  order_delivered: 'Đơn hàng đã giao',
  order_meeting_deposit: 'Đặt cọc đơn nhận tại cửa hàng thành công',
  order_cod_deposit: 'Đã xác nhận thanh toán trước',
  order_meeting_confirmed: 'Lịch giao dịch đã được xác nhận',
  order_handover_completed: 'Đã bàn giao đơn hàng',
  order_shipment_created: 'Đơn hàng đã có mã vận chuyển',
  order_shipment_picked_up: 'Đơn vị vận chuyển đã lấy hàng',
  order_shipment_in_transit: 'Đơn hàng đang vận chuyển',
  order_shipment_out_for_delivery: 'Đơn hàng đang được giao',
  order_shipment_delivered: 'Giao hàng thành công',
  order_shipment_failed: 'Đơn hàng chưa được giao thành công',
  order_shipment_returning: 'Đơn hàng đang hoàn về cửa hàng',
  order_shipment_returned: 'Đơn hàng đã hoàn về cửa hàng',
  order_shipment_exception: 'Đơn hàng gặp sự cố vận chuyển',
  order_return_received: 'Cửa hàng đã nhận hàng trả lại',
  order_return_rejected: 'Khiếu nại bị từ chối',
  complaint_received: 'Cửa hàng đã nhận khiếu nại',
  complaint_confirmed: 'Cửa hàng đã xác nhận khiếu nại',
  complaint_evidence_requested: 'Cửa hàng hỏi thêm bằng chứng',
};

const rowsOf = ({ alerts, customerNotices }: OrderMessages) =>
  [
    ...alerts.map(({ id, title, content, createdAt, deliveries }) => ({
      ...{ key: `alert-${id}`, title, note: 'Báo cho cửa hàng', content, createdAt, deliveries },
    })),
    ...customerNotices.map(({ id, kind, readAt, createdAt, deliveries }) => ({
      ...{ key: `notice-${id}`, title: KIND_LABELS[kind] ?? kind, content: '', createdAt, deliveries },
      note: `Báo cho khách · ${readAt ? 'đã đọc' : 'chưa đọc'}`,
    })),
  ].toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));

interface IMessagesSectionProps {
  readonly messages: OrderMessages;
  readonly canRetry: boolean;
  readonly onChanged: () => Promise<void>;
}

/** Everything the shop and the customer heard about the order, and whether each message went out. */
export const MessagesSection = ({ messages, canRetry, onChanged }: IMessagesSectionProps) => {
  const { notify } = useToast();
  const { write, problem } = useWrite();
  const [isLong, setIsLong] = useState(false);
  const [busyId, setBusyId] = useState<number>();
  const rows = rowsOf(messages);
  if (rows.length === 0) return null;

  const retry = async (deliveryId: number): Promise<void> => {
    await write(async () => {
      setBusyId(deliveryId);
      try {
        const params = { path: { deliveryId } };
        bodyOf(await shopApi.PUT('/api/v1/admin/notifications/deliveries/{deliveryId}/retry', { params }));
        await onChanged();
        notify({ tone: 'success', title: 'Tin sẽ được gửi lại sau ít giây.' });
      } finally {
        setBusyId(undefined);
      }
    });
  };

  return (
    <FormPageSection
      title={`Thông báo của đơn (${rows.length})`}
      actions={
        rows.length > SHOWN ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setIsLong(!isLong);
            }}
          >
            {isLong ? 'Chỉ xem tin mới nhất' : `Xem ${rows.length - SHOWN} tin trước đó`}
          </Button>
        ) : undefined
      }
    >
      {problem ? <Alert>{problem}</Alert> : null}
      <Trail
        steps={(isLong ? rows : rows.slice(-SHOWN)).map(({ key, title, note, content, createdAt, deliveries }) => ({
          ...{ key, title, at: createdAt },
          ...(!content && { note }),
          children: (
            <>
              {content ? (
                <details>
                  <summary className="min-h-11 cursor-pointer rounded-control text-mist-muted sm:min-h-0 sm:py-0.5">
                    {note} · xem nội dung
                  </summary>
                  <p className="my-1.5 border-l-2 border-mist-line pl-3 wrap-anywhere whitespace-pre-line">{content}</p>
                </details>
              ) : null}
              <MessageStates
                className="mt-2"
                messages={deliveries}
                noticeAt={createdAt}
                busyId={busyId}
                onRetry={canRetry ? (deliveryId) => void retry(deliveryId) : undefined}
              />
            </>
          ),
        }))}
      />
    </FormPageSection>
  );
};
