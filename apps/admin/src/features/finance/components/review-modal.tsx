import { Button, formatDateTime, Modal, Money, Spinner, useToast } from '@mu/ui';
import { useEffect, useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { ConfirmField, MoneyField, TextAreaField } from '../../../components/forms/fields';
import { problemMessage } from '../../../lib/api/api-problem';
import { useWrite } from '../../../hooks/use-write';
import { orderCode } from '../../orders/utils/order';
import { NOTE_MAX } from './expense-modal';
import { loadBookedOrder, type ReviewRequest, saveReview } from '../utils/finance-writes';

type BookedOrderDetail = Awaited<ReturnType<typeof loadBookedOrder>>;

interface IReviewFormProps {
  readonly formId: string;
  readonly order: BookedOrderDetail;
  readonly onSave: (request: ReviewRequest) => void;
}

const ReviewForm = ({ formId, order, onSave }: IReviewFormProps) => {
  const { review, items, expenses, shipments, reviews } = order;
  const [costs, setCosts] = useState<Readonly<Record<number, number | null>>>(() =>
    Object.fromEntries((review?.items ?? []).map(({ orderItemId, unitCostVnd }) => [orderItemId, unitCostVnd])),
  );
  const [isReviewed, setIsReviewed] = useState(review?.costsReviewed ?? false);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const costOf = (lineId: number): number | null => costs[lineId] ?? null;
  const isComplete = items.every(({ id, stockCostVnd }) => costOf(id) !== null || stockCostVnd !== null);

  return (
    <form
      id={formId}
      noValidate
      className="space-y-5 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        if (!note.trim() || (isReviewed && !isComplete)) return;
        onSave({
          expectedVersion: review?.version ?? 0,
          items: items.map(({ id }) => ({ orderItemId: id, unitCostVnd: costOf(id) })),
          costsReviewed: isReviewed,
          note: note.trim(),
        });
      }}
    >
      {items.map(({ id, productName, quantity, unitPriceVnd, partnerId, stockCostVnd }) => (
        <div key={id} className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
          <div>
            <p className="font-medium wrap-anywhere">
              {productName} × {quantity}
            </p>
            <p className="text-muted dark:text-bodydark">
              Giá bán <Money amountVnd={unitPriceVnd} size="sm" />
              {partnerId === null ? '' : ' · hàng của đối tác'}
            </p>
            {stockCostVnd === null ? null : (
              <p>
                Giá vốn theo lô nhập kho: <Money amountVnd={stockCostVnd} size="sm" />
                {quantity > 1 ? ` cho ${quantity} chiếc` : ''}
              </p>
            )}
          </div>
          <MoneyField
            label={`Giá vốn một chiếc, ${productName}`}
            hint={
              stockCostVnd === null
                ? 'Để trống khi chưa rõ. Nhập 0 chỉ khi thật sự không tốn tiền mua.'
                : quantity > 1
                  ? 'Để trống để giữ giá từng lô. Giá nhập tay áp dụng cho tất cả các chiếc trong dòng này.'
                  : 'Để trống để dùng giá theo lô. Chỉ nhập khi giá thật khác.'
            }
            valueVnd={costOf(id)}
            onValueVndChange={(unitCostVnd) => {
              setCosts((current) => ({ ...current, [id]: unitCostVnd }));
              setIsReviewed(false);
            }}
          />
        </div>
      ))}
      <div className="space-y-1 rounded-control border border-ivory-line p-4 dark:border-strokedark">
        <h3 className="font-semibold">Chi phí đã ghi cho đơn</h3>
        {expenses.length === 0 ? <p>Chưa có. Ghi thùng, sửa chữa và phí giao ở Sổ chi phí.</p> : null}
        <ul>
          {expenses.map(({ id, name, amountVnd }) => (
            <li key={id}>
              {name} · <Money amountVnd={amountVnd} size="sm" />
            </li>
          ))}
        </ul>
        {shipments.map(({ trackingNumber, shippingFeeVnd }, index) => (
          <p key={index} className="text-muted dark:text-bodydark">
            Vận đơn {trackingNumber ?? 'chưa có mã'} · phí lúc tạo <Money amountVnd={shippingFeeVnd} size="sm" />, chưa
            tự tính thành chi phí
          </p>
        ))}
      </div>
      <ConfirmField
        label="Tôi đã kiểm tra giá vốn, phí giao cửa hàng chịu và các chi phí khác của đơn này."
        isChecked={isReviewed}
        hasError={isChecked && isReviewed && !isComplete}
        onChange={setIsReviewed}
      />
      {isReviewed && !isComplete ? (
        <Alert tone="warning">Trước hết hãy nhập giá vốn cho những dòng chưa có.</Alert>
      ) : null}
      <TextAreaField
        label="Căn cứ đối soát"
        isRequired
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        error={isChecked && !note.trim() ? 'Ghi căn cứ, ví dụ số phiếu nhập.' : undefined}
        onValueChange={setNote}
      />
      {reviews.length > 0 ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Các lần đối soát ({reviews.length})</summary>
          <ol className="space-y-1">
            {reviews.map(({ version, costsReviewed, note: reason, createdAt }) => (
              <li key={version} className="wrap-anywhere">
                Lần {version} · {formatDateTime(createdAt)} · {costsReviewed ? 'đã rà soát đủ' : 'chưa đủ dữ liệu'} ·{' '}
                {reason}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </form>
  );
};

interface IReviewModalProps {
  readonly orderId: number;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** What the goods of an order cost. Each save is a new version of the review. */
export const ReviewModal = ({ orderId, onClose, onSaved }: IReviewModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [order, setOrder] = useState<BookedOrderDetail>();
  const [loadProblem, setLoadProblem] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    loadBookedOrder(orderId).then(
      (found) => {
        if (isCurrent) setOrder(found);
      },
      (error: unknown) => {
        if (isCurrent) setLoadProblem(problemMessage(error));
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [orderId, loadAttempt]);

  const save = async (request: ReviewRequest): Promise<void> => {
    await write(async () => {
      await saveReview(orderId, request, headersFor(request));
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu đối soát đơn ${orderCode(orderId)}.` });
      onClose();
    });
  };

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={`Đối soát đơn ${orderCode(orderId)}`}
      description="Giá vốn chỉ là tiền mua hàng. Thùng, sửa chữa và phí giao ghi riêng ở Sổ chi phí."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy} disabled={!order}>
          Lưu đối soát
        </Button>
      }
    >
      <div className="space-y-4">
        {loadProblem ? (
          <LoadProblem
            onRetry={() => {
              setLoadProblem(undefined);
              setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            {loadProblem}
          </LoadProblem>
        ) : null}
        {!order && !loadProblem ? <Spinner label="Đang tải đơn hàng" /> : null}
        {order ? <ReviewForm formId={formId} order={order} onSave={(request) => void save(request)} /> : null}
        {problem ? <Alert>{problem}</Alert> : null}
      </div>
    </Modal>
  );
};
