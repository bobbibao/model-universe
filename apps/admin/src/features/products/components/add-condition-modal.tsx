import type { operations } from '@mu/api-client';
import { Button, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { ConditionPicker } from '../../conditions/components/condition-picker';
import { type ConditionNode, ITEM_TYPE_OPTIONS } from '../../conditions/utils/condition-tree';
import { picturesOf, uploadPictures } from '../utils/pictures';
import { PicturesField } from './pictures-field';
import { type Product, productPath } from '../utils/product';

type AddRequest = operations['AdminProductController_addCondition_v1']['requestBody']['content']['application/json'];

interface IAddConditionModalProps {
  readonly product: Product;
  readonly nodes: readonly ConditionNode[];
  readonly onClose: () => void;
}

/** A hidden product of the same model in another condition; the name, brand and box come along. */
export const AddConditionModal = ({ product, nodes, onClose }: IAddConditionModalProps) => {
  const formId = useId();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [itemType, setItemType] = useState(product.itemType);
  const [conditionIds, setConditionIds] = useState<readonly number[]>(product.conditionNodeIds);
  const [percent, setPercent] = useState('');
  const [sellingPriceVnd, setSellingPriceVnd] = useState<number | null>(null);
  const [pictures, setPictures] = useState(() => picturesOf(product));

  const existing = product.products.find(
    (other) =>
      other.itemType === itemType &&
      other.conditionNodeIds.length === conditionIds.length &&
      other.conditionNodeIds.every((id) => conditionIds.includes(id)),
  );
  const isPercent = !percent.trim() || (/^\d{1,3}$/.test(percent) && Number(percent) >= 1 && Number(percent) <= 100);

  const save = async (): Promise<void> => {
    const { main, gallery } = pictures;
    if (!main || !sellingPriceVnd) return;
    await write(async () => {
      const [uploadedMain = main, ...uploadedGallery] = await uploadPictures([main, ...gallery]);
      setPictures({ main: uploadedMain, gallery: uploadedGallery });
      const request: AddRequest = {
        itemType,
        conditionNodeIds: [...conditionIds],
        conditionPercent: itemType === 'preowned' && percent.trim() ? Number(percent) : null,
        sellingPriceVnd,
        imageUrl: uploadedMain.url,
        images: uploadedGallery.map(({ url }) => url),
      };
      const { id, sku } = bodyOf(
        await shopApi.POST('/api/v1/admin/products/{productId}/conditions', {
          params: { path: { productId: product.id }, header: headersFor(request) },
          body: request,
        }),
      );
      onClose();
      await navigate(productPath(id));
      notify({ tone: 'success', title: `Đã tạo ${sku}, đang ẩn và có tồn kho 0.` });
    });
  };

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title="Thêm tổ hợp của mẫu này"
      description={`${product.name} · ${product.brandName}`}
      footer={
        <Button
          type="submit"
          form={formId}
          isLoading={isBusy}
          disabled={existing !== undefined || !sellingPriceVnd || !isPercent || !pictures.main}
        >
          Lưu nháp, tồn kho 0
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
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Loại hàng"
            options={ITEM_TYPE_OPTIONS}
            value={itemType}
            onValueChange={(next) => {
              setItemType(next || 'new');
              setConditionIds([]);
            }}
          />
          <MoneyField
            label="Giá bán thực S"
            isRequired
            valueVnd={sellingPriceVnd}
            onValueVndChange={setSellingPriceVnd}
          />
          {itemType === 'preowned' ? (
            <TextField
              label="Độ mới 2hand (%)"
              type="number"
              min={1}
              max={100}
              value={percent}
              error={isPercent ? undefined : 'Nhập số nguyên từ 1 đến 100.'}
              onValueChange={setPercent}
            />
          ) : null}
        </div>
        <ConditionPicker nodes={nodes} itemType={itemType} chosenIds={conditionIds} onChange={setConditionIds} />
        {existing ? (
          <Alert tone="info">
            Tổ hợp này đã có sản phẩm:{' '}
            <Link to={productPath(existing.id)} className="font-medium underline" onClick={onClose}>
              {existing.sku}
            </Link>
          </Alert>
        ) : null}
        <PicturesField pictures={pictures} onChange={setPictures} isDisabled={isBusy} />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
