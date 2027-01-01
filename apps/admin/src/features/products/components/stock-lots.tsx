import { Button, FormPageSection, formatDateTime, Money, Select } from '@mu/ui';
import type { operations } from '@mu/api-client';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import type { Product } from '../utils/product';

type StockHistory = operations['StockController_listLots_v1']['responses'][200]['content']['application/json'];
type StockLot = StockHistory[number];

const countsOf = (lot: StockLot) => {
  const sold = lot.orders.reduce((sum, order) => sum + (order.status === 'DELIVERED' ? order.quantity : 0), 0);
  const held = lot.orders.reduce(
    (sum, order) => sum + (order.status === 'DELIVERED' ? 0 : order.quantity),
    lot.reservedUnits,
  );
  return { sold, held, other: lot.quantity - lot.unitsLeft - sold - held };
};

const FILTERS = [
  { value: 'all', label: 'Tất cả lô' },
  { value: 'available', label: 'Còn hàng' },
  { value: 'sold', label: 'Có hàng đã bán' },
  { value: 'held', label: 'Có hàng đang giữ' },
] as const;

type LotFilter = (typeof FILTERS)[number]['value'];
type LotState = { readonly history: StockHistory } | { readonly problem: string };

const LotRow = ({ lot }: { readonly lot: StockLot }) => {
  const { sold, held, other } = countsOf(lot);
  const returned = lot.orders.reduce((sum, order) => sum + order.returned, 0);
  return (
    <details className="border-b border-ivory-line last:border-0 dark:border-strokedark">
      <summary className="cursor-pointer px-3 py-3 marker:text-muted sm:px-4">
        <div className="inline-grid w-[calc(100%-1.25rem)] grid-cols-2 gap-3 align-top sm:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
          <span className="col-span-2 sm:col-span-1">
            <strong>Lô #{lot.lotId}</strong>
            <span className="block text-xs text-muted dark:text-bodydark">
              {formatDateTime(lot.receivedAt)} · nhập {lot.quantity} chiếc
            </span>
          </span>
          <span>
            <span className="block text-xs text-muted dark:text-bodydark">Giá nhập / chiếc</span>
            {lot.unitCostVnd === null ? 'Chưa rõ' : <Money amountVnd={lot.unitCostVnd} />}
          </span>
          <span>
            <span className="block text-xs text-muted dark:text-bodydark">Còn sẵn</span>
            <strong>{lot.unitsLeft}</strong>
          </span>
          <span>
            <span className="block text-xs text-muted dark:text-bodydark">Đang giữ / giao</span>
            <strong>{held}</strong>
          </span>
          <span>
            <span className="block text-xs text-muted dark:text-bodydark">Đã bán</span>
            <strong>{sold}</strong>
          </span>
        </div>
      </summary>
      <div className="space-y-2 border-t border-ivory-line px-4 py-3 text-sm dark:border-strokedark">
        <p className="font-semibold">Đơn hàng của lô</p>
        {lot.orders.length > 0 ? (
          <ul className="divide-y divide-ivory-line dark:divide-strokedark">
            {lot.orders.map(({ orderId, status, quantity, returned: returnedUnits, unitPriceVnd }) => (
              <li key={orderId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                <span>
                  <Link className="font-medium underline" to={`/orders/${orderId}`}>
                    Đơn #{orderId}
                  </Link>{' '}
                  ·{' '}
                  {quantity === 0
                    ? 'Đã nhập trả toàn bộ'
                    : status === 'DELIVERED'
                      ? 'Đã giao'
                      : status === 'SHIPPED'
                        ? 'Đang giao'
                        : 'Chờ giao'}
                </span>
                <span>
                  {quantity || returnedUnits} chiếc
                  {unitPriceVnd === null ? (
                    ' · xem giá trong đơn'
                  ) : (
                    <>
                      {' '}
                      × <Money size="sm" amountVnd={unitPriceVnd} />
                    </>
                  )}
                  {quantity > 0 && returnedUnits > 0 ? ` · đã nhập trả ${returnedUnits} chiếc` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted dark:text-bodydark">Chưa có đơn bán ghi nhận cho lô này.</p>
        )}
        {lot.reservedUnits > 0 ? <p>{lot.reservedUnits} chiếc giữ qua giỏ hàng hoặc phiếu giữ hàng.</p> : null}
        {other > 0 ? <p>{other} chiếc đã ra khỏi lô qua nghiệp vụ khác hoặc chưa gắn đơn.</p> : null}
        {lot.orders.length > 0 ? (
          <p className="text-xs text-muted dark:text-bodydark">
            Đơn giá trong đơn chưa trừ giảm giá cấp đơn hoặc hoàn tiền. Số đã bán là hàng đã giao
            {returned > 0 ? ', đã trừ hàng nhập trả' : ''}.
          </p>
        ) : null}
      </div>
    </details>
  );
};

type IStockProduct = Pick<
  Product,
  'id' | 'stock' | 'sellingPriceVnd' | 'listingStatus' | 'isArchived' | 'inventoryStatus'
>;

export const StockLots = ({ product }: { readonly product: IStockProduct }) => {
  const { id: productId, stock, sellingPriceVnd } = product;
  const isListed =
    !product.isArchived && product.listingStatus === 'published' && product.inventoryStatus === 'available';
  const [result, setResult] = useState<LotState>();
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<LotFilter>('all');
  useEffect(() => {
    const request = new AbortController();
    void shopApi
      .GET('/api/v1/admin/products/{productId}/stock-lots', {
        params: { path: { productId } },
        signal: request.signal,
      })
      .then(bodyOf)
      .then(
        (history) => {
          if (!request.signal.aborted) setResult({ history });
        },
        (error: unknown) => {
          if (!request.signal.aborted) setResult({ problem: problemMessage(error) });
        },
      );
    return () => {
      request.abort();
    };
  }, [productId, stock, attempt]);

  const retry = (): void => {
    setResult(undefined);
    setAttempt((current) => current + 1);
  };

  if (!result)
    return (
      <p role="status" className="p-4 text-sm">
        Đang tải lịch sử lô hàng…
      </p>
    );
  if ('problem' in result)
    return (
      <Alert>
        {result.problem}{' '}
        <Button size="sm" variant="secondary" onClick={retry}>
          Tải lại
        </Button>
      </Alert>
    );

  const { history: lots } = result;
  const units = lots.reduce((sum, lot) => sum + lot.unitsLeft, 0);
  const withoutLot = Math.max(0, stock - units);
  const displayed = lots.filter((lot) => {
    const { sold, held } = countsOf(lot);
    return (
      filter === 'all' ||
      (filter === 'available' && lot.unitsLeft > 0) ||
      (filter === 'sold' && sold > 0) ||
      (filter === 'held' && held > 0)
    );
  });
  return (
    <FormPageSection
      title="Theo dõi bán hàng theo lô"
      actions={
        <Button asChild size="sm" variant="secondary">
          <Link to={`/stock?productId=${productId}`}>Xem phiếu nhập kho</Link>
        </Button>
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ivory-line pb-4 dark:border-strokedark">
        <div>
          <p className="text-xs text-muted dark:text-bodydark">Giá niêm yết hiện tại</p>
          {sellingPriceVnd === null ? (
            <strong>Chưa có giá</strong>
          ) : (
            <Money amountVnd={sellingPriceVnd} size="lg" className="font-semibold" />
          )}
        </div>
        <p className="text-sm">
          {isListed
            ? stock > 0
              ? `Đang bán · ${stock} chiếc sẵn hàng`
              : 'Đang niêm yết · Hết hàng'
            : `Chưa mở bán · ${stock} chiếc trong kho`}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted dark:text-bodydark">Mở từng lô để xem đơn và giá bán.</p>
        <Select
          aria-label="Lọc lô hàng"
          value={filter}
          options={FILTERS}
          onValueChange={(next) => {
            setFilter(FILTERS.find(({ value }) => value === next)?.value ?? 'all');
          }}
        />
      </div>
      {withoutLot > 0 ? (
        <p className="text-sm text-muted dark:text-bodydark">{withoutLot} chiếc tồn chưa ghép được với lô nhập.</p>
      ) : null}
      {displayed.length > 0 ? (
        <div className="rounded-control border border-ivory-line text-sm dark:border-strokedark">
          {displayed.map((lot) => (
            <LotRow key={lot.lotId} lot={lot} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted dark:text-bodydark">
          {lots.length > 0 ? 'Không có lô khớp bộ lọc.' : 'Sản phẩm chưa có dữ liệu theo lô.'}
        </p>
      )}
    </FormPageSection>
  );
};
