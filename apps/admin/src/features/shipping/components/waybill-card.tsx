import { Button, formatDateTime, Money, StatusBadge, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useWrite } from '../../../hooks/use-write';
import { isAtShop, type NextStatus, type Waybill, WAYBILL_STATUSES } from '../utils/delivery';
import { cancelWaybill, carrierLabelOf, correctWaybill } from '../utils/delivery-writes';
import { useLabels } from '../hooks/use-labels';

const REASON_MIN = 3;
const REASON_MAX = 500;
const isReason = (reason: string): boolean => reason.trim().length >= REASON_MIN;

interface IWaybillProps {
  readonly orderId: number;
  readonly waybill: Waybill;
  readonly onChanged: () => Promise<void>;
}

/** Where the parcel really is, when the carrier has it wrong or the waybill is a simulated one. */
const Correction = ({ orderId, waybill, onChanged }: IWaybillProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<NextStatus | ''>('');
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const isReasonNeeded = waybill.mode === 'live' || status === 'DELIVERY_FAILED' || reason.trim() !== '';

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!status || (isReasonNeeded && !isReason(reason))) {
      focusFirstError(box);
      return;
    }
    await write(async () => {
      await correctWaybill(orderId, waybill.id, { status, reason: reason.trim() || null });
      await onChanged();
      notify({ tone: 'success', title: 'Đã sửa trạng thái vận đơn.' });
    });
  };

  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Sửa trạng thái vận đơn</summary>
      <div ref={box} className="space-y-4">
        <SelectField
          label="Trạng thái mới"
          isRequired
          placeholder="Chọn trạng thái"
          options={WAYBILL_STATUSES[waybill.status].next.map((value) => ({
            value,
            label: WAYBILL_STATUSES[value].label,
          }))}
          value={status}
          error={isChecked && !status ? 'Chọn trạng thái.' : undefined}
          onValueChange={setStatus}
        />
        <TextField
          label="Lý do"
          hint={waybill.mode === 'live' ? 'Bắt buộc với vận đơn thật.' : 'Bắt buộc khi giao thất bại.'}
          maxLength={REASON_MAX}
          value={reason}
          error={isChecked && isReasonNeeded && !isReason(reason) ? 'Ghi ít nhất 3 ký tự.' : undefined}
          onValueChange={setReason}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button size="sm" variant="secondary" isLoading={isBusy} onClick={() => void save()}>
          Lưu trạng thái
        </Button>
      </div>
    </details>
  );
};

const Cancellation = ({ orderId, waybill, onChanged }: IWaybillProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const box = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const cancel = async (): Promise<void> => {
    setIsChecked(true);
    if (!isReason(reason)) {
      focusFirstError(box);
      return;
    }
    await write(async () => {
      await cancelWaybill(orderId, waybill.id, reason.trim());
      await onChanged();
      notify({ tone: 'success', title: `Đã hủy vận đơn ${waybill.shopCode}.` });
    });
  };

  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-danger">Hủy vận đơn</summary>
      <div ref={box} className="space-y-4">
        <TextField
          label="Lý do hủy vận đơn"
          hint="Đơn hàng vẫn giữ nguyên và có thể tạo vận đơn khác."
          isRequired
          maxLength={REASON_MAX}
          value={reason}
          error={isChecked && !isReason(reason) ? 'Ghi ít nhất 3 ký tự.' : undefined}
          onValueChange={setReason}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button size="sm" variant="danger" isLoading={isBusy} onClick={() => void cancel()}>
          Hủy vận đơn này
        </Button>
      </div>
    </details>
  );
};

/** One waybill: its codes and money, its labels, and what happened to the parcel. */
export const WaybillCard = ({ canManage, ...props }: IWaybillProps & { readonly canManage: boolean }) => {
  const { waybill, onChanged } = props;
  const labels = useLabels(onChanged);
  const { label, look, next } = WAYBILL_STATUSES[waybill.status];
  const isLive = waybill.mode === 'live';
  const history = waybill.history.filter(({ isApplied }) => isApplied);

  return (
    <li className="space-y-3 rounded-control border border-ivory-line p-4 text-sm dark:border-strokedark">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold wrap-anywhere">
            {waybill.shopCode} · {waybill.carrierName ?? 'Chưa có hãng'}
          </h3>
          <p className="text-muted wrap-anywhere dark:text-bodydark">
            {[
              waybill.parcelCount > 1 && `Kiện ${waybill.parcelIndex}/${waybill.parcelCount}`,
              waybill.trackingCode ?? 'Chưa có mã vận đơn',
              !isLive && 'mô phỏng',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <StatusBadge status={look} label={label} />
      </div>
      {waybill.isUnanswered ? (
        <Alert tone="warning">
          Hãng chưa trả lời đã tạo vận đơn hay chưa. Hãy tìm mã {waybill.shopCode} trên SuperAI, hủy ở đó nếu có, rồi
          hủy vận đơn này trước khi tạo lại.
        </Alert>
      ) : null}
      {waybill.status === 'DELIVERY_FAILED' && waybill.failureReason ? (
        <Alert tone="warning">{waybill.failureReason}</Alert>
      ) : null}
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-muted dark:text-bodydark">Thu hộ</dt>
          <dd>
            <Money amountVnd={waybill.codAmountVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Phí vận chuyển</dt>
          <dd>
            <Money amountVnd={waybill.shippingFeeVnd} size="sm" />
          </dd>
        </div>
        {isAtShop(waybill) ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Phiếu giao hàng</dt>
            <dd className="font-medium">
              {waybill.printedAt ? `Đã in ${formatDateTime(waybill.printedAt)}` : 'Chưa in'}
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="flex flex-wrap gap-2">
        {isAtShop(waybill) && !waybill.isUnanswered ? (
          <>
            {isLive ? (
              <Button
                size="sm"
                disabled={labels.isBusy}
                onClick={() => void labels.showCarrierLabels(() => carrierLabelOf(waybill.id))}
              >
                In tem {waybill.carrierName ?? 'hãng vận chuyển'}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={isLive ? 'secondary' : 'primary'}
              disabled={labels.isBusy}
              onClick={() => void labels.print([waybill.id], 'A6')}
            >
              {isLive ? 'In phiếu đóng gói' : waybill.printedAt ? 'In lại phiếu giao hàng' : 'In phiếu giao hàng'}
            </Button>
          </>
        ) : null}
        {waybill.trackingUrl ? (
          <Button asChild size="sm" variant="secondary">
            <a href={waybill.trackingUrl} target="_blank" rel="noreferrer">
              Theo dõi trên trang của hãng
            </a>
          </Button>
        ) : null}
      </div>
      {isAtShop(waybill) ? (
        <p className="text-muted dark:text-bodydark">
          {isLive
            ? 'Dán tem của hãng lên kiện để người lấy hàng quét mã. Phiếu đóng gói để trong thùng.'
            : 'Dán tem lên kiện trước khi người lấy hàng tới nhận.'}{' '}
          <Link to="/shipping/print" className="font-medium underline">
            In nhiều đơn cùng lúc
          </Link>
        </p>
      ) : null}
      {labels.problem ? <Alert>{labels.problem}</Alert> : null}
      {history.length > 0 ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Hành trình ({history.length})</summary>
          <ol className="space-y-1">
            {history.map(({ status, reason, at }) => (
              <li key={`${at} ${status}`} className="wrap-anywhere">
                {[formatDateTime(at), WAYBILL_STATUSES[status].label, reason].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {canManage && next.length > 0 ? <Correction key={`status ${waybill.status}`} {...props} /> : null}
      {canManage && isAtShop(waybill) ? <Cancellation {...props} /> : null}
    </li>
  );
};
