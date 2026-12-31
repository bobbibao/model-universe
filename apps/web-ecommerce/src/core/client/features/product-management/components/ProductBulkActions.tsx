'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import SelectField from '@/components/FormElements/SelectField';
import ConditionTreePicker from '@/components/Store/ConditionTreePicker';
import Modal from '@/components/Modal/Modal';
import ConfirmModal from '@/components/Modal/ConfirmModal';
import TextField from '@/components/FormElements/TextField';
import TextAreaField from '@/components/FormElements/TextAreaField';
import Api from '@/core/client/api/Api';
import ProductApi from '@/core/client/api/Product';
import { showToast } from '@/shared/client/utils/toast';
import { INVENTORY_STATUS_VALUES, type ProductBulkChanges, type ProductBulkItem } from '@/shared/product-bulk';
import type { InventoryStatus } from '@/shared/types/product';
import {
  STOCK_ADJUSTMENT_LABELS,
  STOCK_ADJUSTMENT_REASONS,
  type StockAdjustmentReason,
} from '@/shared/stock-adjustment';

export type SelectedBulkProduct = ProductBulkItem & { name: string; stock: number; isArchived: boolean };
type StockMode = '' | 'set' | 'add';
const MAX_STOCK = 100_000;
export function BulkCheckbox({
  checked,
  mixed = false,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <label className="product-bulk-checkbox" onClick={(event) => event.stopPropagation()}>
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export default function ProductBulkActions({
  selected,
  onClear,
  onFinished,
}: {
  selected: SelectedBulkProduct[];
  onClear: () => void;
  onFinished: () => void;
}) {
  const en = useLocale() === 'en';
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const products = useTranslations('adminProducts');
  // The two most used changes have their own button and only ask once.
  const [saleChange, setSaleChange] = useState<'stop' | 'resume' | null>(null);
  const [sale, setSale] = useState(''),
    [inventoryStatus, setInventoryStatus] = useState<InventoryStatus | ''>(''),
    [reference, setReference] = useState('');
  const [featured, setFeatured] = useState(''),
    [type, setType] = useState('');
  const [changeConditions, setChangeConditions] = useState(false),
    [ids, setIds] = useState<number[]>([]);
  const [stockMode, setStockMode] = useState<StockMode>(''),
    [stockValue, setStockValue] = useState(''),
    [stockReason, setStockReason] = useState<StockAdjustmentReason | ''>(''),
    [stockNote, setStockNote] = useState('');
  const attempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  const stockAttempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  if (!selected.length) return null;
  // The stock correction: every selected product set to one quantity, or moved by the same amount.
  const amount = Number(stockValue);
  const amountValid =
    stockValue.trim() !== '' &&
    Number.isSafeInteger(amount) &&
    (stockMode === 'set' ? amount >= 0 && amount <= MAX_STOCK : amount !== 0 && Math.abs(amount) <= MAX_STOCK);
  const targetOf = (product: SelectedBulkProduct) => (stockMode === 'set' ? amount : product.stock + amount);
  const outOfRange = amountValid && selected.some((product) => targetOf(product) < 0 || targetOf(product) > MAX_STOCK);
  const stockReady =
    !!stockMode &&
    amountValid &&
    !outOfRange &&
    !!stockReason &&
    (stockReason !== 'other' || stockNote.trim().length >= 5);
  const stockIncomplete = !!stockMode && !stockReady;
  const changes: ProductBulkChanges = {
    ...(sale ? { isArchived: sale === 'stop' } : {}),
    ...(inventoryStatus ? { inventoryStatus } : {}),
    ...(reference ? { serviceReferenceEnabled: reference === 'true' } : {}),
    ...(featured ? { isFeatured: featured === 'true' } : {}),
    ...(type ? { condition: type } : {}),
    ...(changeConditions ? { conditionNodeIds: ids } : {}),
  };
  // The number of products changed, or undefined when the server refused (its reason is already shown).
  const update = async (next: ProductBulkChanges) => {
    const items = selected.map(({ id, expectedUpdatedAt }) => ({ id, expectedUpdatedAt }));
    const signature = JSON.stringify({ items, changes: next });
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    const result = await ProductApi.bulkUpdate({ items, changes: next, requestKey: attempt.current.key });
    return result.ok ? result.result.updatedCount : undefined;
  };
  // Products already in the wanted state stay as they are.
  const toChange = selected.filter((product) => product.isArchived !== (saleChange === 'stop')).length;
  const applySaleChange = async () => {
    const stops = saleChange === 'stop';
    const updated = await update({ isArchived: stops });
    setSaleChange(null);
    if (updated === undefined) return;
    showToast.success(stops ? `Đã ngưng bán ${updated} sản phẩm.` : `Đã bán lại ${updated} sản phẩm.`);
    onFinished();
  };
  const featuresOffSale = featured === 'true' && sale === 'stop';
  const apply = async () => {
    setBusy(true);
    try {
      if (Object.keys(changes).length) {
        const updated = await update(changes);
        if (updated === undefined) return;
        if (!stockReady) showToast.success(en ? `Updated ${updated} products.` : `Đã cập nhật ${updated} sản phẩm.`);
      }
      if (stockReady) {
        const data = {
          mode: stockMode,
          value: amount,
          reason: stockReason,
          note: stockNote.trim(),
          items: selected.map(({ id, stock }) => ({ id, expectedStock: stock })),
        };
        const signature = JSON.stringify(data);
        if (stockAttempt.current?.signature !== signature)
          stockAttempt.current = { signature, key: crypto.randomUUID() };
        try {
          const response = await Api.post('/admin/products/bulk-stock-adjustment', {
            ...data,
            requestKey: stockAttempt.current.key,
          });
          const updated = (response.data as { updatedCount?: number })?.updatedCount ?? 0;
          showToast.success(`Đã điều chỉnh tồn kho ${updated} sản phẩm.`);
          stockAttempt.current = undefined;
        } catch {
          // The shared API shows the server's reason; the form stays open for a retry.
          return;
        }
      }
      setOpen(false);
      onFinished();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="product-bulk-toolbar" role="region" aria-label="Thao tác với sản phẩm đã chọn">
        <span>
          {selected.length} {en ? 'selected' : 'sản phẩm đã chọn'}
        </span>
        <button type="button" onClick={onClear}>
          {en ? 'Clear' : 'Bỏ chọn'}
        </button>
        <button type="button" className="product-bulk-stop" onClick={() => setSaleChange('stop')}>
          Ngưng bán
        </button>
        <button type="button" onClick={() => setSaleChange('resume')}>
          Bán lại
        </button>
        <button
          type="button"
          className="product-bulk-primary"
          onClick={() => {
            setSale('');
            setInventoryStatus('');
            setReference('');
            setFeatured('');
            setType('');
            setChangeConditions(false);
            setIds([]);
            setStockMode('');
            setStockValue('');
            setStockReason('');
            setStockNote('');
            setOpen(true);
          }}
        >
          {en ? 'Bulk update' : 'Cập nhật hàng loạt'}
        </button>
      </div>
      <Modal
        open={open}
        size="lg"
        title={en ? 'Bulk update' : 'Cập nhật hàng loạt'}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        footer={
          <>
            <button
              className="mu-button mu-button-secondary"
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              {en ? 'Cancel' : 'Hủy'}
            </button>
            <button
              className="mu-button"
              type="button"
              disabled={busy || stockIncomplete || featuresOffSale || (!Object.keys(changes).length && !stockReady)}
              onClick={() => void apply()}
            >
              {busy ? '…' : en ? `Apply to ${selected.length} products` : `Áp dụng cho ${selected.length} sản phẩm`}
            </button>
          </>
        }
      >
        <fieldset disabled={busy} className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Trạng thái bán"
              name="bulkSale"
              value={sale}
              placeholder="Giữ nguyên"
              options={[
                { value: 'stop', label: 'Ngưng bán (ẩn khỏi cửa hàng)' },
                { value: 'resume', label: 'Bán lại (hiện trên cửa hàng)' },
              ]}
              onChange={(event) => setSale(event.target.value)}
            />
            <SelectField
              label={products('inventoryStatus')}
              name="bulkInventoryStatus"
              value={inventoryStatus}
              placeholder="Giữ nguyên"
              options={INVENTORY_STATUS_VALUES.map((value) => ({ value, label: products(`inventoryStates.${value}`) }))}
              onChange={(event) => setInventoryStatus(event.target.value as InventoryStatus | '')}
            />
            <SelectField
              label="Báo giá thu / trade / cầm theo S"
              name="bulkReference"
              value={reference}
              placeholder="Giữ nguyên"
              options={[
                { value: 'true', label: 'Có dùng S đã duyệt' },
                { value: 'false', label: 'Không dùng' },
              ]}
              onChange={(event) => setReference(event.target.value)}
            />
            <SelectField
              error={featuresOffSale ? 'Sản phẩm ngưng bán không thể nổi bật.' : undefined}
              label={en ? 'Featured' : 'Nổi bật'}
              name="bulkFeatured"
              value={featured}
              placeholder={en ? 'Keep unchanged' : 'Giữ nguyên'}
              options={[
                { value: 'true', label: en ? 'Featured' : 'Bật nổi bật' },
                { value: 'false', label: en ? 'Not featured' : 'Tắt nổi bật' },
              ]}
              onChange={(event) => setFeatured(event.target.value)}
            />
            <SelectField
              label={en ? 'Item type' : 'Loại hàng'}
              name="bulkType"
              value={type}
              placeholder={en ? 'Keep unchanged' : 'Giữ nguyên'}
              options={[
                { value: 'new', label: 'New' },
                { value: 'preowned', label: '2hand' },
              ]}
              onChange={(event) => setType(event.target.value)}
            />
          </div>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={changeConditions}
              onChange={(event) => setChangeConditions(event.target.checked)}
            />
            {en ? 'Replace condition selection' : 'Thay thế các tình trạng đã chọn'}
          </label>
          {changeConditions && (
            <ConditionTreePicker value={ids} itemType={type === 'new' ? 'new' : 'preowned'} onChange={setIds} />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label={en ? 'Stock' : 'Tồn kho'}
              name="bulkStockMode"
              value={stockMode}
              placeholder={en ? 'Keep unchanged' : 'Giữ nguyên'}
              options={[
                { value: 'set', label: en ? 'Set every product to' : 'Đặt tồn mỗi sản phẩm bằng' },
                { value: 'add', label: en ? 'Add or remove (−)' : 'Cộng thêm hoặc trừ bớt (−)' },
              ]}
              onChange={(event) => setStockMode(event.target.value as StockMode)}
            />
            {stockMode && (
              <TextField
                label={stockMode === 'set' ? (en ? 'Quantity' : 'Số lượng') : en ? 'Change' : 'Thay đổi'}
                name="bulkStockValue"
                type="number"
                step={1}
                min={stockMode === 'set' ? 0 : undefined}
                inputMode="numeric"
                value={stockValue}
                placeholder={stockMode === 'set' ? '0' : '+2 / −1'}
                error={outOfRange ? (en ? 'A product would go below 0.' : 'Có sản phẩm sẽ xuống dưới 0.') : undefined}
                onChange={(event) => setStockValue(event.target.value)}
              />
            )}
            {stockMode && (
              <SelectField
                label={en ? 'Reason' : 'Lý do'}
                name="bulkStockReason"
                placeholder={en ? 'Choose a reason' : 'Chọn lý do'}
                value={stockReason}
                options={STOCK_ADJUSTMENT_REASONS.map((value) => ({ value, label: STOCK_ADJUSTMENT_LABELS[value] }))}
                onChange={(event) => setStockReason(event.target.value as StockAdjustmentReason)}
              />
            )}
            {stockMode && (
              <TextAreaField
                label={stockReason === 'other' ? 'Ghi chú (bắt buộc)' : 'Ghi chú'}
                name="bulkStockNote"
                rows={1}
                maxLength={500}
                value={stockNote}
                onChange={(event) => setStockNote(event.target.value)}
              />
            )}
          </div>
          <div className="catalog-inline-notice">
            <strong>{en ? 'Preview' : 'Xem trước'}</strong>
            <p>
              {en
                ? 'Prices stay unchanged. Duplicate combinations or identities with stock/history block the whole update. A stock change is recorded per product in the stock history.'
                : 'Giữ nguyên giá. Nếu trùng tổ hợp hoặc đổi định danh đang có hàng/lịch sử, toàn bộ lượt cập nhật sẽ bị chặn. Thay đổi tồn kho được ghi vào lịch sử điều chỉnh của từng sản phẩm.'}
            </p>
            <ul>
              {selected.map((product) => (
                <li key={product.id}>
                  #{product.id} · {product.name} ·{' '}
                  {stockReady ? (
                    <strong>
                      {en ? 'stock' : 'tồn'} {product.stock} → {targetOf(product)}
                    </strong>
                  ) : (
                    <>
                      {en ? 'stock' : 'tồn'} {product.stock}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </fieldset>
      </Modal>
      <ConfirmModal
        open={saleChange !== null}
        title={saleChange === 'resume' ? 'Bán lại sản phẩm đã chọn?' : 'Ngưng bán sản phẩm đã chọn?'}
        message={
          <div className="catalog-inline-notice">
            <p>
              {saleChange === 'resume'
                ? `${toChange} sản phẩm sẽ hiện lại trên cửa hàng.`
                : `${toChange} sản phẩm sẽ bị ẩn khỏi cửa hàng và tắt nổi bật. Tồn kho, giá và lịch sử giữ nguyên; bán lại được bất cứ lúc nào.`}
              {toChange < selected.length && ` ${selected.length - toChange} sản phẩm còn lại đã ở trạng thái này.`}
            </p>
            <ul>
              {selected.map((product) => (
                <li key={product.id}>
                  #{product.id} · {product.name}
                </li>
              ))}
            </ul>
          </div>
        }
        confirmLabel={saleChange === 'resume' ? `Bán lại ${toChange} sản phẩm` : `Ngưng bán ${toChange} sản phẩm`}
        danger={saleChange === 'stop'}
        onConfirm={applySaleChange}
        onClose={() => setSaleChange(null)}
      />
    </>
  );
}
