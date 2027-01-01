import { customerCancellationFeeVnd } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useShopFormat } from '@/hooks/use-shop-format';
import { Modal } from '@/components/dialogs/modal';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type IOrderView, needsCancelRequest, type Order, orderCode } from '../utils/order';

const REASONS = [
  'changed_mind',
  'wrong_address',
  'wrong_item',
  'found_better_price',
  'delivery_too_slow',
  'duplicate_order',
  'other',
] as const;
type Reason = (typeof REASONS)[number];
const NOTE_MIN = 10;
const NOTE_MAX = 500;

interface IReasonsProps {
  readonly reason: Reason | undefined;
  readonly onPick: (reason: Reason) => void;
}

const Reasons = ({ reason, onPick }: IReasonsProps) => {
  const t = useTranslations('cancellation');
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">{t('reasonTitle')}</legend>
      {REASONS.map((value) => (
        <label key={value} className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name="cancel-reason"
            className="mt-1"
            checked={reason === value}
            onChange={() => {
              onPick(value);
            }}
          />
          {t(`reasons.${value}`)}
        </label>
      ))}
    </fieldset>
  );
};

export interface ICancelOrderModalProps {
  readonly order: IOrderView;
  readonly onCancelled: (order: Order) => void;
  readonly onClose: () => void;
}

/** Asks why. An order nobody paid for is cancelled at once; with money or a waybill the shop is asked to do it. */
export const CancelOrderModal = ({ order, onCancelled, onClose }: ICancelOrderModalProps) => {
  const t = useTranslations('cancellation');
  const tCheckout = useTranslations('checkout');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [reason, setReason] = useState<Reason>();
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const busy = useRef(false);
  const { money } = useShopFormat();
  const feeVnd = customerCancellationFeeVnd(order);
  const isRequest = needsCancelRequest(order);
  const isNoteNeeded = reason === 'other';
  const isNoteShort = isNoteNeeded && note.trim().length < NOTE_MIN;

  const cancel = async (): Promise<void> => {
    if (reason === undefined || busy.current) return;
    busy.current = true;
    setIsBusy(true);
    try {
      const params = { path: { orderId: order.id } };
      const body = { reason, note: note.trim() };
      const cancelled = await answerOf(visitorApi().PUT('/api/v1/orders/{orderId}/cancel', { params, body }));
      const isDone = cancelled.status === 'CANCELLED';
      notify({ tone: 'success', title: tCheckout(isDone ? 'toastCancelled' : 'toastCancelRequested') });
      onCancelled(cancelled);
      onClose();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      busy.current = false;
      setIsBusy(false);
    }
  };

  const close = (): void => {
    if (!isBusy) onClose();
  };

  return (
    <Modal
      title={tCheckout('cancelOrderConfirm', { id: orderCode(order.id) })}
      onClose={close}
      footer={
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={close}
            className="rounded-md px-4 py-2 font-medium text-body hover:underline disabled:opacity-60"
          >
            {t('keep')}
          </button>
          <button
            type="button"
            onClick={() => {
              void cancel();
            }}
            disabled={reason === undefined || isNoteShort || isBusy}
            className="rounded-md bg-danger px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {isBusy ? tCommon('processing') : t(isRequest ? 'confirmRequest' : 'confirm')}
          </button>
        </>
      }
    >
      <Reasons reason={reason} onPick={setReason} />
      <label className="mu-field mt-4">
        {t(isNoteNeeded ? 'noteRequired' : 'note')}
        <textarea
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
          aria-invalid={isNoteShort}
        />
      </label>
      <p className="mu-note mt-3 text-sm">
        {feeVnd > 0
          ? t('codNotice', { fee: money(feeVnd), refund: money(order.prepaidVnd - feeVnd) })
          : t(isRequest ? 'requestNotice' : 'immediateNotice')}
      </p>
    </Modal>
  );
};
