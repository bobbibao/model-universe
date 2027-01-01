import {
  Button,
  Checkbox,
  DataTable,
  formatDate,
  type IDataTableColumn,
  Image,
  ListPage,
  Money,
  Select,
  StatCard,
  useToast,
} from '@mu/ui';
import { useRef, useState } from 'react';
import {
  Link,
  type ShouldRevalidateFunction,
  useLoaderData,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { loadCategories } from '../../categories/utils/categories';
import { loadConditionNodes } from '../../conditions/utils/condition-tree';
import type { IAdminSession } from '../../session/utils/session';
import { BulkEditModal } from '../components/bulk-edit-modal';
import { productPath, type ProductRow } from '../utils/product';
import { ProductFilters } from '../components/product-filters';
import { type ProductChange, SelectionBar } from '../components/selection-bar';
import { SaleStateModal } from '../components/sale-state-modal';
import { useListPlace } from '../hooks/use-list-place';
import { LIST_SIZES, MAX_SHELF_ROWS, rememberedSize, rememberSize, toListSize } from '../utils/list-place';
import {
  type IProductQuery,
  isSortKey,
  productSearch,
  readProductQuery,
  requestOf,
  toSortState,
} from '../utils/product-query';
import { conditionText, ProductStatus } from '../components/product-status';
import { StockAdjustmentModal } from '../components/stock-adjustment-modal';

export const loader = async () => {
  const [categories, nodes, figures] = await Promise.all([
    loadCategories(),
    loadConditionNodes(),
    // Only for an admin: what the stock is worth is not for staff.
    shopApi.GET('/api/v1/admin/products/stats').catch(() => undefined),
  ]);
  return { categories, nodes, totals: figures?.data?.totals };
};

export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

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
        containerClassName="size-10 rounded-[6px] bg-cream-soft"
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
        <Link
          to={productPath(id)}
          className="line-clamp-1 font-semibold text-ink hover:underline dark:text-white"
          title={name}
        >
          {name}
        </Link>
        <span className="line-clamp-1 text-xs break-all text-admin-muted dark:text-bodydark">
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
    className: 'text-right whitespace-nowrap',
    render: ({ sellingPriceVnd, salePriceVnd, listPriceVnd, discountPercent }) => (
      <>
        <Money amountVnd={sellingPriceVnd ?? salePriceVnd} size="sm" className="font-semibold" />
        {discountPercent > 0 ? (
          <span className="block text-xs text-admin-muted dark:text-bodydark">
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
    className: 'text-right whitespace-nowrap',
    render: ({ stock }) => <span className={stock === 0 ? 'font-semibold text-danger' : ''}>{stock}</span>,
  },
  { key: 'sold', header: 'Đã bán', isSortable: true, className: 'text-right whitespace-nowrap' },
  {
    key: 'receivedAt',
    header: 'Ngày nhập',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ receivedAt }) => formatDate(receivedAt),
  },
  { key: 'status', header: 'Trạng thái', render: (product) => <ProductStatus {...product} /> },
];

export const Page = () => {
  const { categories, nodes, totals } = useLoaderData<typeof loader>();
  const { role } = useOutletContext<IAdminSession>();
  const [search, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const pageContainer = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<ReadonlyMap<number, ProductRow>>(new Map());
  const [change, setChange] = useState<ProductChange>();

  const [size, setSize] = useState(rememberedSize);

  const query = readProductQuery(search);
  const queryKey = JSON.stringify({
    q: query.q,
    categoryId: query.categoryId,
    state: query.state,
    stock: query.stock,
    sort: query.sort,
    direction: query.direction,
  });

  const show = (next: Partial<IProductQuery>, replace = false): void => {
    const isFilterChange = Object.keys(next).some((key) => key !== 'page' && key !== 'sort' && key !== 'direction');
    if (isFilterChange && selected.size > 0) setSelected(new Map());
    setSearch(productSearch({ ...query, page: 1, ...next }), { replace: replace || 'q' in next });
  };

  const {
    data: products,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page: query.page,
    queryKey,
    fixedRows: LIST_SIZES.find(({ value }) => value === size)?.rows,
    onPageChange: (page) => {
      show({ page }, true);
    },
    load: async (page, perPage) =>
      bodyOf(
        await shopApi.GET('/api/v1/admin/products', { params: { query: requestOf({ ...query, page }, perPage) } }),
      ),
  });

  useListPlace(pageContainer, products !== undefined);

  const items = products?.items ?? [];
  const summary = products?.summary;

  const select = (rows: readonly ProductRow[], isChosen: boolean): void => {
    const next = new Map(selected);
    for (const row of rows) {
      if (isChosen) next.set(row.id, row);
      else next.delete(row.id);
    }
    if (next.size > MAX_SHELF_ROWS) {
      notify({ tone: 'warning', title: `Chỉ chọn tối đa ${MAX_SHELF_ROWS} sản phẩm mỗi lần.` });
      return;
    }
    setSelected(next);
  };

  /** What was chosen shows its values from before the change, so nothing stays chosen. */
  const finish = async (): Promise<void> => {
    await Promise.all([revalidate(), reload()]);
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
      ref={pageContainer}
      isFitted
      // Room below the last row for the bar of the chosen products.
      className={chosen.length > 0 ? 'max-md:pb-36' : undefined}
      title="Danh mục mô hình"
      banner={problem ? <Alert>{problem}</Alert> : undefined}
      stats={
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <StatCard
            label="Số lượng tồn kho"
            isLoading={!summary}
            value={summary?.stock ?? 0}
            detail={summary ? `${summary.models} mẫu · ${summary.products} sản phẩm` : undefined}
            iconName="box"
          />
          {totals ? (
            <>
              <StatCard
                label="Giá trị bán dự kiến"
                amountVnd={totals.sellingValueVnd}
                detail="Theo giá bán hiện tại"
                iconName="coin"
              />
              <StatCard
                label="Vốn hàng tồn"
                amountVnd={totals.costVnd}
                detail="Theo giá vốn đã nhập"
                iconName="shield"
              />
              <StatCard
                label="Lãi gộp dự kiến"
                amountVnd={totals.sellingValueVnd - totals.costVnd}
                detail="Chưa trừ ưu đãi và chi phí"
                iconName="trend"
              />
            </>
          ) : null}
        </div>
      }
      actions={
        <Button asChild>
          <Link to="/products/create">+ Thêm sản phẩm</Link>
        </Button>
      }
      filters={
        <>
          <div className={chosen.length > 0 ? 'md:hidden' : undefined}>
            <ProductFilters
              query={query}
              categories={categories}
              stockLevels={summary?.stockLevels ?? []}
              isLoading={isLoading}
              onChange={show}
            />
          </div>
          {chosen.length > 0 ? (
            <SelectionBar
              count={chosen.length}
              onChange={setChange}
              onClear={() => {
                setSelected(new Map());
              }}
            />
          ) : null}
        </>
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
        pagination={products ? paginationOf(products) : undefined}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-products"
        labels={{ tableRegion: 'Danh sách sản phẩm', recordCount: (count) => `${count} sản phẩm` }}
        paginationSummary={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {products
              ? `Trang ${products.page}/${paginationOf(products).totalPages} · ${products.total} sản phẩm`
              : null}
            <Select
              aria-label="Số dòng mỗi trang"
              className="w-40"
              options={LIST_SIZES}
              value={size}
              onValueChange={(value) => {
                const next = toListSize(value);
                rememberSize(next);
                setSize(next);
              }}
            />
          </span>
        }
      />
      {change === 'stop' || change === 'resume' ? (
        <SaleStateModal
          change={change}
          products={chosen}
          onClose={() => {
            setChange(undefined);
          }}
          onSaved={finish}
        />
      ) : null}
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
