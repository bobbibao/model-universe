'use client';
import { useEffect, useRef, useState } from 'react';
import type { AdminProduct } from '@/shared/types/product';
import Modal from '@/components/Modal/Modal';
import SelectField from '@/components/FormElements/SelectField';
import TextField from '@/components/FormElements/TextField';
import TextAreaField from '@/components/FormElements/TextAreaField';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import {
  STOCK_ADJUSTMENT_LABELS,
  STOCK_ADJUSTMENT_REASONS,
  type StockAdjustmentReason,
} from '@/shared/stock-adjustment';

interface Adjustment {
  id: number;
  delta: number;
  before: number;
  after: number;
  reason: StockAdjustmentReason;
  note: string | null;
  by: string | null;
  createdAt: string;
}

// Correct a product's stock without a receipt or an order (count, damage, loss, a unit found…). The admin enters the
// quantity really available for sale; the change and its reason are kept in the stock history below.
export default function StockAdjustment({
  product,
  onAdjusted,
}: {
  product: AdminProduct;
  onAdjusted: (stock: number) => void;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [stock, setStock] = useState(String(product.stock)),
    [reason, setReason] = useState<StockAdjustmentReason | ''>(''),
    [note, setNote] = useState(''),
    [history, setHistory] = useState<Adjustment[]>([]);
  const attempt = useRef<{ signature: string; key: string } | undefined>(undefined);
  const loadHistory = () =>
    Api.get(`/admin/products/${product.id}/stock-adjustments`)
      .then((response) => setHistory(response.data as Adjustment[]))
      .catch(() => undefined);
  useEffect(() => {
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  const next = Number(stock);
  const valid = stock.trim() !== '' && Number.isSafeInteger(next) && next >= 0 && next <= 100_000;
  const delta = valid ? next - product.stock : 0;
  const ready = valid && delta !== 0 && !!reason && (reason !== 'other' || note.trim().length >= 5);

  const save = async () => {
    const data = { newStock: next, expectedStock: product.stock, reason, note: note.trim() };
    const signature = JSON.stringify(data);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true);
    try {
      await Api.post(
        `/admin/products/${product.id}/stock-adjustment`,
        { ...data, requestKey: attempt.current.key },
        { quiet: true },
      );
      showToast.success(`Đã điều chỉnh tồn kho: ${product.stock} → ${next}.`);
      attempt.current = undefined;
      setOpen(false);
      onAdjusted(next);
      void loadHistory();
    } catch {
      /* The shared API shows the server's reason; the draft stays for a retry. */
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="product-form-section grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="catalog-form-note">
          Tồn đang bán được: <strong>{product.stock}</strong>. Nhập kho và đơn hàng tự cập nhật số này; khi số thực tế
          khác (kiểm kê, hỏng, mất, tìm thấy, trưng bày…), dùng điều chỉnh tồn kho.
        </p>
        <button
          className="mu-button mu-button-secondary"
          type="button"
          onClick={() => {
            setStock(String(product.stock));
            setReason('');
            setNote('');
            setOpen(true);
          }}
        >
          Điều chỉnh tồn kho
        </button>
      </div>
      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Lịch sử điều chỉnh ({history.length})</summary>
          <ul className="mt-2 grid gap-1 text-sm">
            {history.map((row) => (
              <li key={row.id}>
                {new Date(row.createdAt).toLocaleString('vi-VN')} · {row.before} → {row.after} (
                {row.delta > 0 ? `+${row.delta}` : row.delta}) · {STOCK_ADJUSTMENT_LABELS[row.reason] ?? row.reason}
                {row.note ? ` – ${row.note}` : ''}
                {row.by ? ` · ${row.by}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Modal
        open={open}
        title="Điều chỉnh tồn kho"
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="mu-button mu-button-secondary"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Hủy
            </button>
            <button type="button" className="mu-button" disabled={busy || !ready} onClick={() => void save()}>
              {busy ? 'Đang lưu…' : 'Lưu điều chỉnh'}
            </button>
          </>
        }
      >
        <fieldset disabled={busy} className="grid gap-4">
          <p className="catalog-form-note">
            {product.sku} · tồn hiện tại {product.stock}. Nhập số lượng thực tế còn bán được (không tính hàng đã nằm
            trong đơn hoặc đang được giữ).
          </p>
          <TextField
            label="Số lượng thực tế"
            name="adjustStock"
            type="number"
            min={0}
            max={100000}
            step={1}
            inputMode="numeric"
            value={stock}
            hint={valid && delta !== 0 ? `Thay đổi: ${delta > 0 ? `+${delta}` : delta}` : undefined}
            error={stock.trim() !== '' && !valid ? 'Nhập số nguyên từ 0 đến 100.000.' : undefined}
            onChange={(event) => setStock(event.target.value)}
          />
          <SelectField
            label="Lý do"
            name="adjustReason"
            placeholder="Chọn lý do"
            value={reason}
            options={STOCK_ADJUSTMENT_REASONS.map((value) => ({ value, label: STOCK_ADJUSTMENT_LABELS[value] }))}
            onChange={(event) => setReason(event.target.value as StockAdjustmentReason)}
          />
          <TextAreaField
            label={reason === 'other' ? 'Ghi chú (bắt buộc)' : 'Ghi chú'}
            name="adjustNote"
            rows={2}
            maxLength={500}
            value={note}
            hint={reason === 'other' ? 'Ghi rõ lý do, ít nhất 5 ký tự.' : undefined}
            onChange={(event) => setNote(event.target.value)}
          />
        </fieldset>
      </Modal>
    </section>
  );
}
