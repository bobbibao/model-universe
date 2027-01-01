import { Button, Checkbox, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { ConditionPicker } from '../../conditions/components/condition-picker';
import { type ConditionNode, ITEM_TYPE_OPTIONS, type ItemType } from '../../conditions/utils/condition-tree';
import { INVENTORY_STATUS_OPTIONS, type InventoryStatus, type ProductRow } from '../utils/product';
import { type BulkChanges, editInBulk } from '../utils/product-bulk';

const SALE_OPTIONS = [
  { value: 'stop', label: 'Ngưng bán (ẩn khỏi cửa hàng)' },
  { value: 'resume', label: 'Bán lại (hiện trên cửa hàng)' },
] as const;

const REFERENCE_OPTIONS = [
  { value: 'on', label: 'Có dùng S đã duyệt' },
  { value: 'off', label: 'Không dùng' },
] as const;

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
  const [sale, setSale] = useState<'stop' | 'resume' | ''>('');
  const [inventoryStatus, setInventoryStatus] = useState<InventoryStatus | ''>('');
  const [reference, setReference] = useState<'on' | 'off' | ''>('');
  const [featured, setFeatured] = useState<'on' | 'off' | ''>('');
  const [hasPlace, setHasPlace] = useState(false);
  const [itemType, setItemType] = useState<ItemType>('new');
  const [conditionIds, setConditionIds] = useState<readonly number[]>([]);

  const changes: BulkChanges = {
    ...(sale && { isArchived: sale === 'stop' }),
    ...(inventoryStatus && { inventoryStatus }),
    ...(reference && { isServiceReference: reference === 'on' }),
    ...(featured && { isFeatured: featured === 'on' }),
    ...(hasPlace && { itemType, conditionNodeIds: [...conditionIds] }),
  };
  const isContradiction = sale === 'stop' && featured === 'on';

  const save = async (): Promise<void> => {
    const { isDone } = await write(async () => {
      const { updatedCount } = await editInBulk(products, changes, headersFor);
      await onSaved();
      notify({ tone: 'success', title: `Đã cập nhật ${updatedCount} sản phẩm.` });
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
      description="Giá, tồn kho, SKU và ảnh giữ nguyên. Một sản phẩm không đủ điều kiện thì cả lô dừng lại."
      footer={
        <Button
          type="submit"
          form={formId}
          isLoading={isBusy}
          disabled={Object.keys(changes).length === 0 || isContradiction}
        >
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
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Trạng thái bán"
            emptyLabel="Giữ nguyên"
            options={SALE_OPTIONS}
            value={sale}
            onValueChange={setSale}
          />
          <SelectField
            label="Trạng thái kho"
            emptyLabel="Giữ nguyên"
            options={INVENTORY_STATUS_OPTIONS}
            value={inventoryStatus}
            onValueChange={setInventoryStatus}
          />
          <SelectField
            label="Báo giá thu mua, trade và cầm cố"
            emptyLabel="Giữ nguyên"
            options={REFERENCE_OPTIONS}
            value={reference}
            onValueChange={setReference}
          />
          <SelectField
            label="Nổi bật"
            emptyLabel="Giữ nguyên"
            options={FEATURED_OPTIONS}
            value={featured}
            error={isContradiction ? 'Sản phẩm ngưng bán không thể nổi bật.' : undefined}
            onValueChange={setFeatured}
          />
        </div>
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
