import { Button, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { ModelProduct } from './model-products';
import type { Product } from '../utils/product';
import { conditionText } from './product-status';

const MAX_REASON_LENGTH = 2000;

interface IStockTransferModalProps {
  readonly product: Product;
  readonly targets: readonly ModelProduct[];
  readonly onClose: () => void;
  readonly onTransferred: () => Promise<void>;
}

/** Units that turn out to be in another condition move to the product of that condition. */
export const StockTransferModal = ({ product, targets, onClose, onTransferred }: IStockTransferModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [targetId, setTargetId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');

  const isQuantity = /^\d{1,6}$/.test(quantity) && Number(quantity) >= 1 && Number(quantity) <= product.stock;

  const save = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      const request = {
        fromProductId: product.id,
        toProductId: Number(targetId),
        quantity: Number(quantity),
        reason: reason.trim(),
      };
      assertDone(
        await shopApi.POST('/api/v1/admin/stock-transfers', {
          params: { header: headersFor(request) },
          body: request,
        }),
      );
      await onTransferred();
      notify({ tone: 'success', title: `Đã chuyển ${request.quantity} chiếc.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title="Chuyển hàng sang tổ hợp khác"
      description={`${product.sku} đang có ${product.stock} chiếc sẵn bán. Giá giữ nguyên; lần chuyển được lưu lịch sử.`}
      footer={
        <Button type="submit" form={formId} isLoading={isBusy} disabled={!targetId || !isQuantity || !reason.trim()}>
          Xác nhận chuyển
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <SelectField
          label="Sản phẩm đích"
          isRequired
          placeholder="Chọn tổ hợp"
          options={targets.map((target) => ({
            value: String(target.id),
            label: `${target.sku} · ${conditionText(target)}`,
          }))}
          value={targetId}
          onValueChange={setTargetId}
        />
        <TextField
          label="Số lượng"
          isRequired
          type="number"
          min={1}
          max={product.stock}
          value={quantity}
          error={isQuantity ? undefined : `Nhập số nguyên từ 1 đến ${product.stock}.`}
          onValueChange={setQuantity}
        />
        <TextAreaField
          label="Kết quả kiểm hàng và lý do chuyển"
          isRequired
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          value={reason}
          onValueChange={setReason}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
