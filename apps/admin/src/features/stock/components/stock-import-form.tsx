import { Button, FormPageSection, formatVnd, Icon, IconButton, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusHeading, focusWhenLost } from '../../../lib/focus/focus-management';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import type { ProductRow } from '../../products/utils/product';
import type { Supplier } from '../../products/components/product-fields';
import { ReceiptLines } from './receipt-lines';
import { ProductPicker } from '../../products/components/product-picker';
import { receiveStock, type StockImportRequest } from '../utils/stock-import';

/** Nobody restocks what is off sale; what staff added waits for an admin and may come in before. */
const RESTOCKED = ['active', 'review'] as const;
const MAX_LINES = 50;
const MAX_NOTE_LENGTH = 500;

interface ILine {
  readonly product: Pick<ProductRow, 'id' | 'name' | 'sku' | 'stock'>;
  readonly quantity: string;
  readonly importPriceVnd: number | null;
}

const isQuantity = (text: string): boolean => /^\d{1,6}$/.test(text) && Number(text) >= 1 && Number(text) <= 100_000;

interface IStockImportFormProps {
  readonly suppliers: readonly Supplier[];
  readonly onReceived: () => Promise<void>;
}

/** Goods from a supplier: filled in, read once more, then added to the stock at once. */
export const StockImportForm = ({ suppliers, onReceived }: IStockImportFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const section = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [lines, setLines] = useState<readonly ILine[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>();
  const { question } = useUnsavedGuard(lines.length > 0 || note !== '');

  const change = (id: number, next: Partial<ILine>): void => {
    setLines((current) => current.map((line) => (line.product.id === id ? { ...line, ...next } : line)));
  };

  const review = (): void => {
    setIsChecked(true);
    clearProblem();
    const hasRightLines = lines.every((line) => isQuantity(line.quantity) && line.importPriceVnd !== null);
    const isValid = lines.length > 0 && hasRightLines && supplierId !== '';
    if (!isValid) {
      focusFirstError(form);
      return;
    }
    setIsReviewing(true);
    setStatusMessage(`Đang xem lại phiếu nhập gồm ${lines.length} sản phẩm.`);
    focusHeading(section);
  };

  const receive = async (): Promise<void> => {
    const request: StockImportRequest = {
      supplierId: Number(supplierId),
      note: note.trim() || null,
      items: lines.map(({ product, quantity, importPriceVnd }) => ({
        productId: product.id,
        quantity: Number(quantity),
        importPriceVnd: importPriceVnd ?? 0,
      })),
    };
    await write(async () => {
      const { id, totalCostVnd } = await receiveStock(request, headersFor(request));
      setLines([]);
      setSupplierId('');
      setNote('');
      setIsChecked(false);
      setIsReviewing(false);
      const message = `Đã lưu phiếu nhập #${id}, tổng giá trị ${formatVnd(totalCostVnd)}.`;
      setStatusMessage(message);
      notify({ tone: 'success', title: message });
      await onReceived();
      focusHeading(section);
    });
  };

  if (isReviewing) {
    return (
      <FormPageSection ref={section} title="Xác nhận phiếu nhập" description="Tồn kho được cộng ngay khi lưu.">
        {question}
        {statusMessage ? (
          <p role="status" className="sr-only">
            {statusMessage}
          </p>
        ) : null}
        <div className="flex flex-col gap-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted dark:text-bodydark">Nhà cung cấp</dt>
              <dd className="font-medium">{suppliers.find(({ id }) => String(id) === supplierId)?.name}</dd>
            </div>
            {note.trim() ? (
              <div>
                <dt className="text-xs text-muted dark:text-bodydark">Ghi chú</dt>
                <dd className="wrap-anywhere">{note}</dd>
              </div>
            ) : null}
          </dl>
          <ReceiptLines
            items={lines.map(({ product, quantity, importPriceVnd }) => ({
              productId: product.id,
              name: product.name,
              sku: product.sku,
              quantity: Number(quantity),
              importPriceVnd: importPriceVnd ?? 0,
            }))}
            totalCostVnd={lines.reduce((sum, line) => sum + Number(line.quantity) * (line.importPriceVnd ?? 0), 0)}
          />
          {problem ? <Alert>{problem}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="ghost"
              disabled={isBusy}
              onClick={() => {
                setIsReviewing(false);
                focusHeading(section);
              }}
            >
              Quay lại sửa
            </Button>
            <Button isLoading={isBusy} onClick={() => void receive()}>
              Lưu phiếu nhập
            </Button>
          </div>
        </div>
      </FormPageSection>
    );
  }

  return (
    <FormPageSection
      ref={section}
      title="Phiếu nhập mới"
      description="Chọn sản phẩm, số lượng và giá nhập của từng sản phẩm."
    >
      {question}
      {statusMessage ? (
        <p role="status" className="sr-only">
          {statusMessage}
        </p>
      ) : null}
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          review();
        }}
      >
        {lines.length > 0 ? (
          <ul className="flex flex-col gap-4">
            {lines.map(({ product, quantity, importPriceVnd }) => (
              <li
                key={product.id}
                className="rounded-2xl bg-mist-veil grid grid-cols-1 gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_8rem_12rem_auto] sm:items-start"
              >
                <fieldset className="contents">
                  <legend className="sr-only">{product.name}</legend>
                  <div className="min-w-0 text-sm sm:pt-8">
                    <p className="font-medium wrap-anywhere">{product.name}</p>
                    <p className="text-xs text-muted dark:text-bodydark">
                      {product.sku} · Tồn {product.stock}
                    </p>
                  </div>
                  <TextField
                    label="Số lượng"
                    type="number"
                    min={1}
                    value={quantity}
                    error={isChecked && !isQuantity(quantity) ? 'Nhập số từ 1.' : undefined}
                    onValueChange={(next) => {
                      change(product.id, { quantity: next });
                    }}
                  />
                  <MoneyField
                    label="Giá nhập"
                    valueVnd={importPriceVnd}
                    error={isChecked && importPriceVnd === null ? 'Nhập giá nhập.' : undefined}
                    onValueVndChange={(next) => {
                      change(product.id, { importPriceVnd: next });
                    }}
                  />
                  <IconButton
                    aria-label={`Bỏ ${product.name}`}
                    className="justify-self-end sm:mt-7"
                    onClick={() => {
                      setLines((current) => current.filter((line) => line.product.id !== product.id));
                      setStatusMessage(`Đã bỏ ${product.name} khỏi phiếu nhập.`);
                      focusWhenLost(section);
                    }}
                  >
                    <Icon name="trash" size={18} />
                  </IconButton>
                </fieldset>
              </li>
            ))}
          </ul>
        ) : null}
        {lines.length < MAX_LINES ? (
          <ProductPicker
            label="Thêm sản phẩm"
            states={RESTOCKED}
            error={isChecked && lines.length === 0 ? 'Hãy thêm ít nhất một sản phẩm.' : undefined}
            takenIds={lines.map(({ product }) => product.id)}
            onPick={(product) => {
              const importPriceVnd = product.importPriceVnd || null;
              setLines((current) => [...current, { product, quantity: '1', importPriceVnd }]);
              setStatusMessage(`Đã thêm ${product.name} vào phiếu nhập.`);
            }}
          />
        ) : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Nhà cung cấp"
            isRequired
            placeholder="Chọn nhà cung cấp"
            options={suppliers.map(({ id, name }) => ({ value: String(id), label: name }))}
            value={supplierId}
            error={isChecked && !supplierId ? 'Vui lòng chọn nhà cung cấp.' : undefined}
            onValueChange={setSupplierId}
          />
          <TextAreaField label="Ghi chú" rows={2} maxLength={MAX_NOTE_LENGTH} value={note} onValueChange={setNote} />
        </div>
        <Button type="submit" className="self-end">
          Kiểm tra lại phiếu
        </Button>
      </form>
    </FormPageSection>
  );
};
