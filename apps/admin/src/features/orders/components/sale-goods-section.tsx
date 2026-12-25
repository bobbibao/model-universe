import { Button, formatVnd, FormPageSection, Icon, IconButton, Image, Money, QuantityStepper } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';
import { conditionText } from '../../products/components/product-status';
import type { SaleQuote } from '../utils/direct-sale';

const MAX_QUANTITY = 999;

export interface ISaleGoods {
  readonly product: ProductRow;
  readonly quantity: number;
}
type QuoteLine = SaleQuote['lines'][number];

/** Goods of partners are sold by the partners. */
const isUnsellable = ({ isArchived, stock, partnerId, inventoryStatus }: ProductRow): boolean =>
  isArchived || stock < 1 || partnerId !== null || inventoryStatus !== 'available';

const detailOf = (product: ProductRow): string =>
  [
    conditionText(product),
    formatVnd(product.salePriceVnd),
    ...(product.partnerId === null ? [] : ['Hàng của đối tác']),
  ].join(' · ');

const issueOf = ({ status, availableStock }: QuoteLine): string | null => {
  if (status === 'OK') return null;
  return status === 'INSUFFICIENT_STOCK' ? `Chỉ còn ${availableStock} chiếc.` : 'Không còn hàng để bán.';
};

interface ILineProps {
  readonly goods: ISaleGoods;
  readonly line: QuoteLine | undefined;
  readonly onChange: (quantity: number) => void;
  readonly onRemove: () => void;
}

const GoodsLine = ({ goods: { product, quantity }, line, onChange, onRemove }: ILineProps) => {
  const issue = line && issueOf(line);
  return (
    <li className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2.5 gap-y-2 py-2.5 sm:grid-cols-[3rem_minmax(0,1fr)_auto_7rem_auto] sm:items-center">
      <span className="relative size-12 overflow-hidden rounded-control bg-fill dark:bg-meta-4">
        <Image src={product.imageUrl} alt="" fit="contain" isFill sizes="48px" />
      </span>
      <div className="min-w-0 text-sm">
        <p className="font-medium wrap-anywhere">{product.name}</p>
        <p className="text-xs wrap-anywhere text-muted dark:text-bodydark">
          {product.sku} · {conditionText(product)}
        </p>
        {line?.product ? <p className="text-xs">{formatVnd(line.product.salePriceVnd)} / chiếc</p> : null}
        {issue ? (
          <p role="alert" className="text-danger">
            {issue}
          </p>
        ) : null}
      </div>
      <div className="col-span-2 flex items-center justify-between gap-2 sm:contents">
        <QuantityStepper
          className="shrink-0"
          value={quantity}
          max={MAX_QUANTITY}
          onValueChange={onChange}
          decreaseLabel={`Bớt ${product.name}`}
          increaseLabel={`Thêm ${product.name}`}
          quantityLabel={`Số lượng ${product.sku}`}
        />
        <p className="text-sm font-semibold sm:text-right">
          {line && !issue ? <Money amountVnd={line.lineTotalVnd} size="sm" /> : '–'}
        </p>
        <IconButton type="button" variant="ghost" aria-label={`Bỏ ${product.name}, ${product.sku}`} onClick={onRemove}>
          <Icon name="trash" size={18} />
        </IconButton>
      </div>
    </li>
  );
};

interface ISaleGoodsSectionProps {
  readonly goods: readonly ISaleGoods[];
  readonly quote: SaleQuote | undefined;
  readonly problem: string | undefined;
  readonly onAskAgain: () => void;
  readonly onChange: (goods: readonly ISaleGoods[]) => void;
}

/** What the customer takes, at the price of the server. */
export const SaleGoodsSection = ({ goods, quote, problem, onAskAgain, onChange }: ISaleGoodsSectionProps) => (
  <FormPageSection
    title="Hàng bán"
    description="Chọn đúng tình trạng và SKU. Giá và tồn kho được kiểm tra lại khi tạo đơn."
    className="p-4 sm:p-5"
    actions={
      goods.length > 0 ? (
        <Button type="button" variant="secondary" size="sm" onClick={onAskAgain}>
          Tải lại giá
        </Button>
      ) : undefined
    }
  >
    <ProductPicker
      label="Thêm mô hình"
      takenIds={goods.map(({ product }) => product.id)}
      detailOf={detailOf}
      isBlocked={isUnsellable}
      onPick={(product) => {
        onChange([...goods, { product, quantity: 1 }]);
      }}
    />
    {problem === undefined ? null : <Alert>{problem}</Alert>}
    {goods.length === 0 ? (
      <p className="text-sm text-muted dark:text-bodydark">Chưa có mô hình nào trong đơn.</p>
    ) : (
      <ul aria-label="Hàng trong đơn" className="divide-y divide-ivory-line dark:divide-strokedark">
        {goods.map((row) => (
          <GoodsLine
            key={row.product.id}
            goods={row}
            line={quote?.lines.find(({ productId }) => productId === row.product.id)}
            onChange={(quantity) => {
              onChange(goods.map((other) => (other === row ? { ...row, quantity } : other)));
            }}
            onRemove={() => {
              onChange(goods.filter((other) => other !== row));
            }}
          />
        ))}
      </ul>
    )}
  </FormPageSection>
);
