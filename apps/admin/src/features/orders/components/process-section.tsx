import { Button, ConfirmDialog, formatDateTime, FormPageSection, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useRescueFocus, useReturnFocus } from '../../../lib/focus/focus-management';
import { LeftOut } from '../../../lib/api/api-problem';
import { useWrite } from '../../../hooks/use-write';
import { CancelOrderModal, NOTE_MAX, NOTE_MIN } from './cancel-order-modal';
import {
  awaitsUpfront,
  CANCEL_REASON_LABELS,
  CANCELLED_BY_LABELS,
  hasOpenCancelRequest,
  type Order,
  orderCode,
  STATUS_LABELS,
} from '../utils/order';
import { changeStatus, confirmOrders, rejectCancelRequest } from '../utils/order-writes';

/** An order without a carrier or a visit moves on by hand. */
const nextStatusOf = ({ fulfillmentMethod, status }: Order): 'SHIPPED' | 'DELIVERED' | null => {
  if (fulfillmentMethod !== null) return null;
  if (status === 'PROCESSING') return 'SHIPPED';
  return status === 'SHIPPED' ? 'DELIVERED' : null;
};

const waitText = (order: Order): string => {
  if (awaitsUpfront(order)) return 'Đang chờ khách chuyển khoản trước.';
  if (hasOpenCancelRequest(order)) return 'Khách đang yêu cầu hủy: xử lý yêu cầu hủy trước.';
  return order.fulfillmentMethod === 'COURIER_COD'
    ? 'Kiểm tra hàng và thông tin giao. Xác nhận xong, vận đơn được tạo tự động.'
    : 'Kiểm tra hàng và thông tin của khách trước khi xác nhận.';
};

interface IProcessSectionProps {
  readonly order: Order;
  readonly canCancel: boolean;
  readonly onChanged: () => Promise<void>;
}

const CancelRequest = ({
  order,
  onAccept,
  onChanged,
}: Omit<IProcessSectionProps, 'canCancel'> & { onAccept: () => void }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const box = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const isNoteShort = note.trim().length < NOTE_MIN;
  const { cancelRequest } = order;
  if (!cancelRequest) return null;

  const reject = async (): Promise<void> => {
    setIsChecked(true);
    if (isNoteShort) {
      focusFirstError(box);
      return;
    }
    await write(async () => {
      await rejectCancelRequest(order.id, note.trim());
      await onChanged();
      notify({ tone: 'success', title: 'Đã từ chối và báo khách.' });
    });
  };

  return (
    <div ref={box} className="space-y-4 rounded-control border border-danger/40 p-4 text-sm">
      <div>
        <p className="font-semibold">Khách yêu cầu hủy đơn</p>
        <p className="mt-1 wrap-anywhere">
          {[CANCEL_REASON_LABELS[cancelRequest.reason], cancelRequest.note].filter(Boolean).join(' – ')}
        </p>
      </div>
      <Button variant="danger" className="w-full" disabled={isBusy} onClick={onAccept}>
        Chấp nhận và hủy đơn
      </Button>
      <TextAreaField
        label="Lý do từ chối (gửi cho khách)"
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={isChecked && isNoteShort ? `Ghi ít nhất ${NOTE_MIN} ký tự.` : undefined}
        onValueChange={setNote}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button variant="secondary" className="w-full" isLoading={isBusy} onClick={() => void reject()}>
        Từ chối yêu cầu
      </Button>
    </div>
  );
};

/** Accepting, moving on and cancelling an order. */
export const ProcessSection = ({ order, canCancel, onChanged }: IProcessSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const section = useRef<HTMLElement>(null);
  const [cancelling, setCancelling] = useState<'staff' | 'accept'>();
  const [isMoving, setIsMoving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>();
  const next = nextStatusOf(order);
  const hasRequest = hasOpenCancelRequest(order);
  const isBlocked = awaitsUpfront(order) || hasRequest;
  const isWaiting = order.status === 'PROCESSING' && order.confirmedAt === null;

  useReturnFocus(isMoving || cancelling !== undefined, section);
  const armFocus = useRescueFocus(
    section,
    `${order.status}:${order.confirmedAt ?? ''}:${order.cancelRequest?.status ?? ''}`,
  );

  const handleChanged = async (): Promise<void> => {
    armFocus();
    await onChanged();
  };

  const confirm = async (): Promise<void> => {
    await write(async () => {
      const { refused } = await confirmOrders([order.id]);
      const [left] = refused;
      if (left) throw new LeftOut(left.reason);
      await handleChanged();
      setStatusMessage('Đã xác nhận đơn.');
      notify({ tone: 'success', title: 'Đã xác nhận đơn.' });
    });
  };

  const moveOn = async (): Promise<void> => {
    if (next === null) return;
    await write(async () => {
      await changeStatus(order.id, { status: next });
      await handleChanged();
      const message = `Đơn đã chuyển sang ${STATUS_LABELS[next]}.`;
      setStatusMessage(message);
      notify({ tone: 'success', title: message });
    });
    setIsMoving(false);
  };

  return (
    <FormPageSection ref={section} title="Xử lý đơn">
      {statusMessage ? (
        <p role="status" className="sr-only">
          {statusMessage}
        </p>
      ) : null}
      {isWaiting ? (
        <div className="space-y-3 text-sm">
          <p>{waitText(order)}</p>
          <Button
            className="w-full"
            disabled={isBlocked}
            isLoading={isBusy && !isMoving}
            onClick={() => void confirm()}
          >
            Xác nhận đơn
          </Button>
        </div>
      ) : null}
      {order.confirmedAt && order.status === 'PROCESSING' ? (
        <p className="text-sm">Đã xác nhận lúc {formatDateTime(order.confirmedAt)}.</p>
      ) : null}
      {next ? (
        <Button
          variant={isWaiting ? 'secondary' : 'primary'}
          className="w-full"
          disabled={isBlocked || isBusy}
          onClick={() => {
            setIsMoving(true);
          }}
        >
          Chuyển sang {STATUS_LABELS[next]}
        </Button>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      {hasRequest && canCancel ? (
        <CancelRequest
          order={order}
          onChanged={handleChanged}
          onAccept={() => {
            setCancelling('accept');
          }}
        />
      ) : null}
      {hasRequest && !canCancel ? (
        <Alert tone="warning">Khách yêu cầu hủy đơn. Quản trị viên cần xử lý yêu cầu này.</Alert>
      ) : null}
      {order.status === 'PROCESSING' && !hasRequest && canCancel ? (
        <Button
          variant="ghost"
          className="w-full text-danger"
          disabled={isBusy}
          onClick={() => {
            setCancelling('staff');
          }}
        >
          Hủy đơn
        </Button>
      ) : null}
      {order.status === 'CANCELLED' ? (
        <p className="text-sm wrap-anywhere">
          Đơn đã hủy{order.cancelledBy ? ` bởi ${CANCELLED_BY_LABELS[order.cancelledBy]}` : ''}
          {order.cancelReason ? `. Lý do: ${CANCEL_REASON_LABELS[order.cancelReason]}` : ''}
          {order.cancelNote ? ` – ${order.cancelNote}` : ''}
        </p>
      ) : null}
      {order.status === 'SHIPPED' && next === null ? (
        <p className="text-sm">Trạng thái tự đổi theo đơn vị vận chuyển.</p>
      ) : null}
      {order.status === 'DELIVERED' ? (
        <p className="text-sm">Đã giao{order.deliveredAt ? ` lúc ${formatDateTime(order.deliveredAt)}` : ''}.</p>
      ) : null}

      {next && isMoving ? (
        <ConfirmDialog
          isOpen
          onOpenChange={setIsMoving}
          title={`Chuyển đơn ${orderCode(order.id)} sang ${STATUS_LABELS[next]}?`}
          description="Khách thấy trạng thái mới ngay."
          confirmLabel={`Chuyển sang ${STATUS_LABELS[next]}`}
          cancelLabel="Để sau"
          onConfirm={moveOn}
        />
      ) : null}
      {cancelling ? (
        <CancelOrderModal
          order={order}
          isAccepting={cancelling === 'accept'}
          onClose={() => {
            setCancelling(undefined);
          }}
          onCancelled={handleChanged}
        />
      ) : null}
    </FormPageSection>
  );
};
