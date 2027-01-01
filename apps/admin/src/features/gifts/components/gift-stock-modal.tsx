import { Button, Modal, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { SelectField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { changeGiftStock, GIFT_STOCK_MAX, type Gift, giftProblemOf, parseGiftQuantity } from '../utils/gift';

const DIRECTIONS = [
  { value: 'in', label: 'Nhập thêm (+)' },
  { value: 'out', label: 'Trừ hao hụt (-)' },
] as const;

type Direction = (typeof DIRECTIONS)[number]['value'];

interface IGiftStockModalProps {
  readonly gift: Gift | undefined;
  readonly isRefreshing: boolean;
  readonly onClose: () => void;
  readonly onRefresh: () => Promise<void>;
}

/** Small dialog to add incoming gift pieces or subtract lost ones. */
export const GiftStockModal = ({ gift, isRefreshing, onClose, onRefresh }: IGiftStockModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();

  const [direction, setDirection] = useState<Direction>('in');
  const [quantity, setQuantity] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [refusalReason, setRefusalReason] = useState<string>();

  const parsed = parseGiftQuantity(quantity);
  const change = parsed !== undefined && parsed > 0 ? (direction === 'out' ? -parsed : parsed) : undefined;
  const nextStock = gift && change !== undefined ? gift.stock + change : undefined;
  const isBelowZero = nextStock !== undefined && nextStock < 0;

  const quantityError =
    change === undefined
      ? `Nhập số nguyên từ 1 đến ${GIFT_STOCK_MAX.toLocaleString('vi-VN')}.`
      : isBelowZero
        ? 'Số lượng trừ vượt quá tồn kho hiện tại.'
        : undefined;

  const displayProblem = giftProblemOf(problem, refusalReason);

  const save = async (): Promise<void> => {
    if (!gift || isRefreshing || isBusy) return;
    setIsChecked(true);
    if (quantityError || change === undefined) {
      focusFirstError(form);
      return;
    }

    setRefusalReason(undefined);
    const request = { change };
    const { isDone, reason } = await write(async () => {
      await changeGiftStock(gift.id, request, headersFor({ giftId: gift.id, ...request }));
      await onRefresh();
    });

    if (!isDone) {
      setRefusalReason(reason);
      if (reason === 'GIFT_STOCK_TOO_LOW') await onRefresh();
      return;
    }

    notify({ tone: 'success', title: `Đã cập nhật tồn kho ${gift.name}.` });
    onClose();
  };

  return (
    <Modal
      isOpen
      size="sm"
      title="Cập nhật tồn kho"
      description={gift?.name}
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      footer={
        <>
          <Button variant="secondary" disabled={isBusy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} isLoading={isBusy} disabled={!gift || isRefreshing}>
            Lưu tồn kho
          </Button>
        </>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {gift ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-fill px-4 py-3 text-sm dark:bg-boxdark-2">
            <span className="text-muted dark:text-bodydark">Tồn kho sau cập nhật</span>
            <span className={`font-semibold tabular-nums${isBelowZero ? ' text-danger' : ''}`}>
              {gift.stock.toLocaleString('vi-VN')}
              {nextStock !== undefined ? ` → ${nextStock.toLocaleString('vi-VN')}` : ''}
            </span>
          </div>
        ) : (
          <LoadProblem isLoading={isRefreshing} onRetry={() => void onRefresh()}>
            Không tìm thấy số tồn mới nhất của quà tặng.
          </LoadProblem>
        )}

        <SelectField
          label="Thao tác"
          options={DIRECTIONS}
          value={direction}
          isDisabled={isBusy}
          onValueChange={(next) => {
            if (next) setDirection(next);
          }}
        />

        <TextField
          label="Số lượng"
          disabled={isBusy}
          isRequired
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          error={isChecked ? quantityError : undefined}
          onValueChange={setQuantity}
        />

        {displayProblem ? <Alert>{displayProblem}</Alert> : null}
      </form>
    </Modal>
  );
};
