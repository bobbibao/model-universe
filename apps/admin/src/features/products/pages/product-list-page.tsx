import {
  Button,
  Checkbox,
  DataTable,
  formatDate,
  type IDataTableColumn,
  Image,
  ListPage,
  Money,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { loadCategories } from '../../categories/utils/categories';
import { loadConditionNodes } from '../../conditions/utils/condition-tree';
import type { IAdminSession } from '../../session/utils/session';
import { BulkEditModal } from '../components/bulk-edit-modal';
import { productPath, type ProductRow } from '../utils/product';
import { ProductFilters } from '../components/product-filters';
import {
  type IProductQuery,
  isSortKey,
  PER_PAGE,
  productSearch,
  readProductQuery,
  requestOf,
  toSortState,
} from '../utils/product-query';
import { conditionText, ProductStatus } from '../components/product-status';
import { StockAdjustmentModal } from '../components/stock-adjustment-modal';

/** As many as the server takes in one change. */
const MAX_SELECTED = 50;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readProductQuery(new URL(request.url).searchParams);
  const [found, categories, nodes] = await Promise.all([
    shopApi.GET('/api/v1/admin/products', { params: { query: requestOf(query) } }),
    loadCategories(),
    loadConditionNodes(),
  ]);
  return { query, categories, nodes, products: bodyOf(found) };
};

const COLUMNS: readonly IDataTableColumn<ProductRow>[] = [
  {
    key: 'imageUrl',
    header: 'Ảnh',
    isEssential: true,
    render: ({ imageUrl }) => (
      <Image
        src={imageUrl}
        alt=""
        fit="contain"
        className="size-full"
        containerClassName="size-14 rounded-control bg-fill"
      />
    ),
  },
  {
    key: 'name',
    header: 'Tên sản phẩm',
    isSortable: true,
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, name, sku }) => (
      <>
        <Link to={productPath(id)} className="font-medium hover:underline">
          {name}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">
          #{id} · {sku}
        </span>
      </>
    ),
  },
  { key: 'condition', header: 'Tình trạng', className: 'min-w-36', render: conditionText },
  {
    key: 'listPriceVnd',
    header: 'Giá bán',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ sellingPriceVnd, salePriceVnd, listPriceVnd, discountPercent }) => (
      <>
        <Money amountVnd={sellingPriceVnd ?? salePriceVnd} size="sm" />
        {discountPercent > 0 ? (
          <span className="block text-xs text-muted dark:text-bodydark">
            <Money amountVnd={listPriceVnd} size="xs" tone="muted" isStrikethrough /> -{Math.round(discountPercent)}%
          </span>
        ) : null}
      </>
    ),
  },
  {
    key: 'stock',
    header: 'Tồn kho',
    isSortable: true,
    render: ({ stock }) => <span className={stock === 0 ? 'font-medium text-danger' : ''}>{stock}</span>,
  },
  { key: 'sold', header: 'Đã bán', isSortable: true },
  {
    key: 'receivedAt',
    header: 'Ngày nhập',
    isSortable: true,
    render: ({ receivedAt }) => formatDate(receivedAt),
  },
  { key: 'status', header: 'Trạng thái', render: (product) => <ProductStatus {...product} /> },
];

export const Page = () => {
  const { query, categories, nodes, products } = useLoaderData<typeof loader>();
  const { items, summary, total, page } = products;
  const { role } = useOutletContext<IAdminSession>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const isLoading = useNavigation().state === 'loading';
  const [selected, setSelected] = useState<ReadonlyMap<number, ProductRow>>(new Map());
  const [change, setChange] = useState<'edit' | 'stock'>();

  const show = (next: Partial<IProductQuery>): void => {
    const isFilterChange = Object.keys(next).some((key) => key !== 'page' && key !== 'sort' && key !== 'direction');
    if (isFilterChange && selected.size > 0) setSelected(new Map());
    setSearch(productSearch({ ...query, page: 1, ...next }), { replace: 'q' in next });
  };

  const select = (rows: readonly ProductRow[], isChosen: boolean): void => {
    const next = new Map(selected);
    for (const row of rows) {
      if (isChosen) next.set(row.id, row);
      else next.delete(row.id);
    }
    if (next.size > MAX_SELECTED) {
      notify({ tone: 'warning', title: `Chỉ chọn tối đa ${MAX_SELECTED} sản phẩm mỗi lần.` });
      return;
    }
    setSelected(next);
  };

  /** What was chosen shows its values from before the change, so nothing stays chosen. */
  const finish = async (): Promise<void> => {
    await revalidate();
    setSelected(new Map());
  };

  const ofShop = items.filter(({ partnerId }) => partnerId === null);
  const chosenHere = ofShop.filter(({ id }) => selected.has(id)).length;
  const selection: IDataTableColumn<ProductRow> = {
    key: 'selection',
    isSelection: true,
    header: (
      <Checkbox
        aria-label="Chọn sản phẩm của cửa hàng trên trang này"
        disabled={ofShop.length === 0}
        checked={chosenHere > 0 && (chosenHere === ofShop.length || 'indeterminate')}
        onCheckedChange={(checked) => {
          select(ofShop, checked === true);
        }}
      />
    ),
    render: (product) => (
      <Checkbox
        aria-label={`Chọn ${product.name}`}
        disabled={product.partnerId !== null}
        checked={selected.has(product.id)}
        onCheckedChange={(checked) => {
          select([product], checked === true);
        }}
      />
    ),
  };
  const chosen = [...selected.values()];

  return (
    <ListPage
      title="Danh mục mô hình"
      subtitle={`${summary.products} sản phẩm · ${summary.models} mẫu · ${summary.stock} chiếc sẵn bán`}
      actions={
        <Button asChild>
          <Link to="/products/create">Thêm sản phẩm</Link>
        </Button>
      }
      filters={
        <ProductFilters
          query={query}
          categories={categories}
          stockLevels={summary.stockLevels}
          isLoading={isLoading}
          onChange={show}
        />
      }
    >
      <DataTable
        columns={role === 'ADMIN' ? [selection, ...COLUMNS] : COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không tìm thấy sản phẩm."
        sort={toSortState(query)}
        onSortChange={({ key, direction }) => {
          if (isSortKey(key)) show({ sort: key, direction });
        }}
        pagination={{ page, total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) }}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-products"
        labels={{ tableRegion: 'Danh sách sản phẩm', recordCount: (count) => `${count} sản phẩm` }}
        actions={
          chosen.length > 0 ? (
            <>
              <span className="text-sm font-medium">Đã chọn {chosen.length}</span>
              <Button
                size="sm"
                onClick={() => {
                  setChange('edit');
                }}
              >
                Sửa hàng loạt
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setChange('stock');
                }}
              >
                Điều chỉnh tồn
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelected(new Map());
                }}
              >
                Bỏ chọn
              </Button>
            </>
          ) : undefined
        }
      />
      {change === 'edit' ? (
        <BulkEditModal
          products={chosen}
          nodes={nodes}
          onClose={() => {
            setChange(undefined);
          }}
          onSaved={finish}
        />
      ) : null}
      {change === 'stock' ? (
        <StockAdjustmentModal
          products={chosen}
          onClose={() => {
            setChange(undefined);
          }}
          onAdjusted={finish}
        />
      ) : null}
    </ListPage>
  );
};
