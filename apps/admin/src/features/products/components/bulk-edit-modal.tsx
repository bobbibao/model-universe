import type { operations } from '@mu/api-client';
import { Button, Checkbox, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { ConditionPicker } from '../../conditions/components/condition-picker';
import { type ConditionNode, ITEM_TYPE_OPTIONS, type ItemType } from '../../conditions/utils/condition-tree';
import type { ProductRow } from '../utils/product';

type BulkRequest = operations['AdminProductController_editInBulk_v1']['requestBody']['content']['application/json'];

const FEATURED_OPTIONS = [
  { value: 'on', label: 'Bật nổi bật' },
  { value: 'off', label: 'Tắt nổi bật' },
] as const;

interface IBulkEditModalProps {
  readonly products: readonly ProductRow[];
  readonly nodes: readonly ConditionNode[];
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** The same change to all chosen products, or to none when one of them cannot take it. */
export const BulkEditModal = ({ products, nodes, onClose, onSaved }: IBulkEditModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [featured, setFeatured] = useState<'on' | 'off' | ''>('');
  const [hasPlace, setHasPlace] = useState(false);
  const [itemType, setItemType] = useState<ItemType>('new');
  const [conditionIds, setConditionIds] = useState<readonly number[]>([]);

  const save = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      const request: BulkRequest = {
        items: products.map(({ id, updatedAt }) => ({ productId: id, expectedUpdatedAt: updatedAt })),
        changes: {
          ...(featured && { isFeatured: featured === 'on' }),
          ...(hasPlace && { itemType, conditionNodeIds: [...conditionIds] }),
        },
      };
      const { selectedCount } = bodyOf(
        await shopApi.POST('/api/v1/admin/products/bulk', { body: request, params: { header: headersFor(request) } }),
      );
      await onSaved();
      notify({ tone: 'success', title: `Đã cập nhật ${selectedCount} sản phẩm.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={`Cập nhật ${products.length} sản phẩm`}
      description="Giá, tồn kho, SKU, ảnh và trạng thái bán giữ nguyên. Một sản phẩm không đủ điều kiện thì cả lô dừng lại."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy} disabled={!featured && !hasPlace}>
          Áp dụng cho {products.length} sản phẩm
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
          label="Nổi bật"
          emptyLabel="Giữ nguyên"
          options={FEATURED_OPTIONS}
          value={featured}
          onValueChange={setFeatured}
        />
        <Checkbox
          label="Đổi loại hàng và tình trạng"
          description="Tình trạng mới thay toàn bộ tình trạng cũ của từng sản phẩm đã chọn."
          checked={hasPlace}
          onCheckedChange={(checked) => {
            setHasPlace(checked === true);
          }}
        />
        {hasPlace ? (
          <>
            <SelectField
              label="Loại hàng"
              options={ITEM_TYPE_OPTIONS}
              value={itemType}
              onValueChange={(next) => {
                setItemType(next || 'new');
                setConditionIds([]);
              }}
            />
            <ConditionPicker nodes={nodes} itemType={itemType} chosenIds={conditionIds} onChange={setConditionIds} />
          </>
        ) : null}
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
