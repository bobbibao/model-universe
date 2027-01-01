import { Money } from '@mu/ui';
import { Link } from 'react-router';
import type { StockImport } from '../utils/stock-import';

type ReceiptLine = Pick<StockImport['items'][number], 'productId' | 'name' | 'sku' | 'quantity' | 'importPriceVnd'>;

export const ReceiptLines = ({
  items,
  totalCostVnd,
  focusProductId,
  canOpenProduct = false,
}: {
  readonly items: readonly ReceiptLine[];
  readonly totalCostVnd: number;
  readonly focusProductId?: number | undefined;
  readonly canOpenProduct?: boolean;
}) => (
  <div>
    <ul className="tiles text-sm">
      {items.map(({ productId, name, sku, quantity, importPriceVnd }) => (
        <li
          key={productId}
          className={`grid items-baseline gap-2 md:grid-cols-[minmax(0,1fr)_auto] ${focusProductId === productId ? 'outline-2 -outline-offset-2 outline-mist-sky' : ''}`}
        >
          <div className="min-w-0 wrap-anywhere">
            {canOpenProduct ? (
              <Link to={`/products/${productId}`} className="font-medium underline-offset-2 hover:underline">
                {name}
              </Link>
            ) : (
              <p className="font-medium">{name}</p>
            )}
            <p className="text-xs text-muted dark:text-bodydark">{sku}</p>
          </div>
          <dl className="grid grid-cols-3 gap-3 tabular-nums md:min-w-64 md:text-right">
            <div>
              <dt className="text-xs text-muted dark:text-bodydark">Số lượng</dt>
              <dd>{quantity}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted dark:text-bodydark">Đơn giá</dt>
              <dd>
                <Money amountVnd={importPriceVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted dark:text-bodydark">Thành tiền</dt>
              <dd className="font-semibold">
                <Money amountVnd={quantity * importPriceVnd} size="sm" />
              </dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
    <dl className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 font-semibold">
      <dt>Tổng giá trị phiếu</dt>
      <dd>
        <Money amountVnd={totalCostVnd} size="lg" />
      </dd>
    </dl>
  </div>
);
