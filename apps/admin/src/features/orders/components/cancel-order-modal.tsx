import { customerCancellationFeeVnd } from '@mu/domain';
import { Button, formatVnd, Modal, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useWrite } from '../../../hooks/use-write';
import { CANCEL_REASON_LABELS, type Order, orderCode } from '../utils/order';
import { changeStatus } from '../utils/order-writes';

const REASONS = [
  'customer_request',
  'out_of_stock',
  'customer_unreachable',
  'payment_not_received',
  'address_unserviceable',
  'suspected_fraud',
  'other',
] as const;
type StaffReason = (typeof REASONS)[number];
const REASON_OPTIONS = REASONS.map((value) => ({ value, label: CANCEL_REASON_LABELS[value] }));

export const NOTE_MIN = 10;
export const NOTE_MAX = 500;

interface ICancelOrderModalProps {
  readonly order: Order;
  /** The customer asked for it, so the reason is known. */
  readonly isAccepting: boolean;
  readonly onClose: () => void;
  readonly onCancelled: () => Promise<void>;
}

export const CancelOrderModal = ({ order, isAccepting, onClose, onCancelled }: ICancelOrderModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [reason, setReason] = useState<StaffReason | ''>(isAccepting ? 'customer_request' : '');
  const [note, setNote] = useState((isAccepting ? order.cancelRequest?.note : null) ?? '');
  const [isChecked, setIsChecked] = useState(false);
  const feeVnd = reason === 'customer_request' ? customerCancellationFeeVnd(order) : 0;
  const errors = {
    reason: reason ? undefined : 'Chọn lý do.',
    note: reason === 'other' && note.trim().length < NOTE_MIN ? `Ghi ít nhất ${NOTE_MIN} ký tự.` : undefined,
  };
  const shown = isChecked ? errors : undefined;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (errors.reason || errors.note) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      await changeStatus(order.id, { status: 'CANCELLED', reason, note: note.trim() });
      await onCancelled();
      notify({ tone: 'success', title: `Đã hủy đơn ${orderCode(order.id)}.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={`Hủy đơn ${orderCode(order.id)}`}
      description="Vận đơn đang chờ lấy hàng được hủy cùng đơn. Nếu shop hủy hoặc có lỗi, chọn lý do của shop để hoàn đủ tiền."
      footer={
        <Button type="submit" form={formId} variant="danger" isLoading={isBusy}>
          Hủy đơn
        </Button>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <SelectField
          label="Lý do"
          isRequired
          placeholder="Chọn lý do"
          options={REASON_OPTIONS}
          value={reason}
          error={shown?.reason}
          onValueChange={setReason}
        />
        {reason && order.prepaidVnd > 0 ? (
          <p role="status">
            Phí hủy {formatVnd(feeVnd)} · Hoàn khách {formatVnd(order.prepaidVnd - feeVnd)}
          </p>
        ) : null}
        <TextAreaField
          label="Ghi chú"
          hint="Khách thấy ghi chú này trong đơn của họ."
          isRequired={reason === 'other'}
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          error={shown?.note}
          onValueChange={setNote}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
