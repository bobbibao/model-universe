'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import { MAX_PRODUCT_BULK } from '@/shared/product-bulk';
import ProductBulkActions, { BulkCheckbox, type SelectedBulkProduct } from '../components/ProductBulkActions';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from '@/i18n/navigation';
import { useRouter } from '@/i18n/navigation';

import DataTable, { DataTableColumn } from '@/components/Tables/DataTable';
import { inputClassName } from '@/components/FormElements/TextField';
import ProductImage from '@/components/ProductImage';
import FilterMultiSelect from '@/components/FormElements/FilterMultiSelect';
import useAdminTableLayout from '@/shared/client/hooks/useAdminTableLayout';
import ProductApi from '@/core/client/api/Product';
import InventoryStats from '../components/InventoryStats';
import { formatVND } from '@/shared/server/utils/utils';
import type { Pagination, SortState } from '@/shared/types/pagination';
import {
  LIST_SIZES,
  PRODUCT_LIST_PATH,
  listQuery,
  readListState,
  rememberList,
  rememberScroll,
  rememberSize,
  rememberedSize,
  takeScroll,
  type ListSize,
} from '../productListState';
import type { AdminProductListItem, AdminCatalogSummary } from '@/shared/types/product';

// Set by the shop agent's inventory adjustments; such products are hidden from the storefront.
const SEARCH_DEBOUNCE_MS = 400;

const ProductList = () => {
  const router = useRouter();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const fittingRows = useAdminTableLayout(workspaceRef);
  // Known after hydration (it is remembered in this browser); nothing loads before that.
  const [size, setSize] = useState<ListSize>();
  const pageSize = size && (LIST_SIZES[size] || fittingRows);
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(searchParams.toString()));
  const t = useTranslations('adminProducts');
  const conditionTypes = useProductConditions();
  const bulk = useTranslations('productBulk');
  const [selected, setSelected] = useState<Record<number, SelectedBulkProduct>>({});
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [summary, setSummary] = useState<AdminCatalogSummary>();
  const [pagination, setPagination] = useState<Pagination>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const ux = useTranslations('commerceUX');
  const [searchInput, setSearchInput] = useState(initial.search);
  const [search, setSearch] = useState(initial.search);
  const [status, setStatus] = useState<string[]>(initial.status);
  // Exact numbers of units in stock to show (none chosen: any quantity).
  const [stock, setStock] = useState<string[]>(initial.stock);
  const [page, setPage] = useState(initial.page);
  const [sort, setSort] = useState<SortState>(initial.sort);
  const query = listQuery({ search, status, stock, page, sort });
  const shownQuery = useRef<string>(undefined);
  const shownSize = useRef(0);
  const scrollTop = useRef(0);

  useEffect(() => {
    setSize(rememberedSize());
    scrollTop.current = takeScroll(window.location.search);
  }, []);

  // Another number of rows per page keeps the first row in view.
  useEffect(() => {
    if (!pageSize) return;
    const before = shownSize.current;
    shownSize.current = pageSize;
    if (before && before !== pageSize) setPage((current) => Math.floor(((current - 1) * before) / pageSize) + 1);
  }, [pageSize]);

  // The address follows the filters...
  useEffect(() => {
    shownQuery.current = query;
    rememberList(query);
    if (window.location.search !== query)
      window.history.replaceState(null, '', `${window.location.pathname}${query}`);
  }, [query]);
  // ...and the filters follow the address when something else changed it (the menu's link to the plain list).
  useEffect(() => {
    if (!window.location.pathname.endsWith(PRODUCT_LIST_PATH)) return;
    const next = readListState(window.location.search);
    if (shownQuery.current === undefined || listQuery(next) === shownQuery.current) return;
    setSearchInput(next.search);
    setSearch(next.search);
    setStatus(next.status);
    setStock(next.stock);
    setPage(next.page);
    setSort(next.sort);
  }, [searchParams]);

  useEffect(() => {
    if (searchInput.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  useEffect(() => {
    if (!pageSize) return;
    let cancelled = false;
    const loadProducts = async () => {
      setLoading(true);
      setFailed(false);
      const result = await ProductApi.getAdminProducts({
        q: search,
        status,
        stock,
        page,
        per_page: pageSize,
        sort: sort.key,
        direction: sort.direction,
      });
      if (cancelled) return;
      // The last page can disappear, for example after the products on it went off sale.
      const lastPage = result?.pagination.totalPages ?? 0;
      if (lastPage > 0 && page > lastPage) return setPage(lastPage);
      setFailed(!result);
      setProducts(result?.data || []);
      setPagination(result?.pagination);
      setSummary(result?.summary);
      setLoading(false);
    };
    void loadProducts();
    return () => {
      cancelled = true;
    };
  }, [search, status, stock, page, pageSize, sort, retry]);

  useEffect(() => {
    setSelected({});
  }, [searchInput, status, stock]);

  // Back from a product: the list stands where it was left. Phones scroll the page, larger screens the table.
  const tableRegion = () => workspaceRef.current?.querySelector<HTMLElement>('.admin-table-scroll');
  const isPhone = () => window.matchMedia('(max-width: 767px)').matches;
  useEffect(() => {
    if (loading || !products.length || !scrollTop.current) return;
    const top = scrollTop.current;
    scrollTop.current = 0;
    if (isPhone()) window.scrollTo({ top, behavior: 'instant' });
    else tableRegion()?.scrollTo({ top, behavior: 'instant' });
  }, [loading, products]);
  const keepPlace = () => rememberScroll(query, isPhone() ? window.scrollY : (tableRegion()?.scrollTop ?? 0));
  // The stock levels to offer: those present under the other filters, plus the chosen ones while they have no rows.
  const stockLevels = [...new Set([...(summary?.stockLevels ?? []), ...stock.map(Number)])].sort((a, b) => a - b);
  const selectionBusy = loading || searchInput.trim() !== search;
  const eligible = products.filter((product) => !product.partnerId && !!product.updatedAt);
  const checkedOnPage = eligible.filter((product) => !!selected[product.id]).length;
  const selectProducts = (rows: AdminProductListItem[], checked: boolean) => {
    const next = { ...selected };
    for (const product of rows) {
      if (checked && !next[product.id] && !product.partnerId && product.updatedAt)
        next[product.id] = {
          id: product.id,
          name: product.name,
          expectedUpdatedAt: product.updatedAt,
          stock: product.stock,
          isArchived: product.isArchived,
        };
      else if (!checked) delete next[product.id];
    }
    if (Object.keys(next).length > MAX_PRODUCT_BULK) {
      toast.error(bulk('limit', { count: MAX_PRODUCT_BULK }));
      return;
    }
    setSelected(next);
  };
  const columns: DataTableColumn<AdminProductListItem>[] = [
    {
      key: 'selection',
      essential: true,
      selection: true,
      className: 'product-bulk-select-cell',
      header: (
        <BulkCheckbox
          label={bulk('selectPage')}
          checked={eligible.length > 0 && checkedOnPage === eligible.length}
          mixed={checkedOnPage > 0 && checkedOnPage < eligible.length}
          disabled={selectionBusy || !eligible.length}
          onChange={(checked) => selectProducts(eligible, checked)}
        />
      ),
      render: (product) => (
        <BulkCheckbox
          label={bulk('selectProduct', { name: product.name })}
          checked={!!selected[product.id]}
          disabled={selectionBusy || !!product.partnerId || !product.updatedAt}
          onChange={(checked) => selectProducts([product], checked)}
        />
      ),
    },
    {
      key: 'imageUrl',
      essential: true,
      header: t('image'),
      className: 'catalog-image-cell',
      render: (product) => (
        <div className="relative h-14 w-14 overflow-hidden rounded bg-gray-2 dark:bg-meta-4">
          <ProductImage src={product.imageUrl} alt={product.name} sizes="56px" />
        </div>
      ),
    },
    { key: 'id', header: 'ID', sortable: true, className: 'catalog-id-cell' },
    {
      key: 'name',
      essential: true,
      header: t('name'),
      sortable: true,
      className: 'catalog-name-cell',
      render: (product) => (
        <div>
          <Link
            href={`/admin/products/${product.id}`}
            onClick={(event) => {
              event.stopPropagation();
              keepPlace();
            }}
            className="font-medium hover:underline"
          >
            {product.name}
          </Link>
          <p className="catalog-sku" title={product.sku}>
            #{product.id} · {product.sku}
          </p>
          <span className="catalog-mobile-condition">
            {product.itemTypeKey === 'new' ? 'New' : '2hand'}
            {product.conditionPercent ? ` · ${product.conditionPercent}%` : ''}
          </span>
        </div>
      ),
    },
    {
      // Every condition the model is stocked in (main listing and condition options), with a price only when available.
      key: 'conditions',
      header: t('conditionColumn'),
      className: 'catalog-condition-cell',
      render: (product) => (
        <div className="catalog-condition-summary">
          {(product.conditions ?? []).map((summary) => (
            <div key={summary.condition}>
              <span
                className={`condition-chip is-${summary.condition}`}
                title={conditionTypes.label(summary.condition)}
              >
                {conditionTypes.label(summary.condition)}
              </span>
            </div>
          ))}
          {!!product.conditionLabels?.length && (
            <span className="catalog-combination-label" title={product.conditionLabels.join(' · ')}>
              {product.conditionLabels.join(' · ')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Giá bán',
      className: 'catalog-price-cell',
      sortable: true,
      render: (product) => (
        <div className="catalog-price-summary">
          <p>{formatVND(product.pricingReferenceMemberVnd ?? product.salePrice, 'vi')}</p>
          <small className="catalog-mobile-stock">Tồn kho: {product.stock}</small>
          {product.discountPercent > 0 && (
            <p className="text-xs text-body">
              <span className="line-through">{formatVND(product.price, 'vi')}</span> -
              {Math.round(product.discountPercent)}%
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Tồn kho',
      className: 'catalog-stock-cell',
      sortable: true,
      render: (product) => (
        <div>
          <span className={product.stock === 0 ? 'text-danger' : ''}>{product.stock}</span>
          {product.groupStock !== undefined && product.groupStock !== product.stock && (
            <p className="text-xs text-body">
              {t('groupStock')}: {product.groupStock}
            </p>
          )}
        </div>
      ),
    },
    { key: 'sold', header: t('sold'), sortable: true, className: 'catalog-number-cell' },
    {
      key: 'productionDate',
      className: 'catalog-date-cell',
      header: t('receivedDate'),
      sortable: true,
      render: (product) =>
        product.productionDate ? new Date(product.productionDate).toLocaleDateString('vi-VN') : '—',
    },
    {
      key: 'isArchived',
      header: t('status'),
      className: 'catalog-status-cell',
      render: (product) => (
        <div className="catalog-status-badges">
          {/* A product staff added waits for an admin to publish it: say so, not just "paused". */}
          {product.isArchived && product.listingStatus === 'review' ? (
            <span className="rounded-full bg-warning/10 px-3 py-1 text-xs font-medium text-warning">
              Chờ duyệt
            </span>
          ) : (
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                product.isArchived ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'
              }`}
            >
              {product.isArchived ? t('archived') : t('active')}
            </span>
          )}
          {product.isFeatured && (
            <span className="rounded-full bg-warning/10 px-3 py-1 text-xs font-medium text-warning">
              {t('featured')}
            </span>
          )}
          {product.inventoryStatus !== 'available' && (
            <span className="rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger">
              {t(`inventoryStates.${product.inventoryStatus}`)}
            </span>
          )}
          {product.salesChannel === 'outlet' && (
            <span className="rounded-full bg-meta-5/10 px-3 py-1 text-xs font-medium text-meta-5">Outlet</span>
          )}
        </div>
      ),
    },
  ];

  const count = (value: number) => value.toLocaleString('vi-VN');
  return (
    <div
      ref={workspaceRef}
      className={`compact-admin-catalog-page catalog-workspace${
        size === 'fit' && !loading && products.length === pageSize ? ' has-full-page' : ''
      }${size !== 'fit' && Object.keys(selected).length ? ' has-selection' : ''}`}
    >
      <h1 className="sr-only">{t('title')}</h1>
      <InventoryStats compact refreshKey={retry} />
      <div className="compact-catalog-results">
        {failed && (
          <div role="alert" className="admin-load-error">
            <span>{ux('loadFailed')}</span>
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              {ux('retry')}
            </button>
          </div>
        )}
        <DataTable
          title={t('list')}
          compactRows
          mergeToolbar
          summary={false}
          paginationSummary={
            pagination
              ? `Trang ${pagination.page} / ${Math.max(1, pagination.totalPages)} · ${count(pagination.total)} sản phẩm`
              : undefined
          }
          actions={
            <>
              <input
                type="search"
                className={`${inputClassName} !py-2 sm:w-64`}
                placeholder={t('search')}
                aria-label={t('search')}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
              <FilterMultiSelect
                label="Trạng thái sản phẩm"
                placeholder="Mọi trạng thái"
                clearLabel="Bỏ lựa chọn"
                values={status}
                options={[
                  { value: 'active', label: t('active') },
                  { value: 'archived', label: t('archived') },
                  { value: 'featured', label: t('featured') },
                  { value: 'held', label: t('held') },
                  { value: 'review', label: 'Chờ duyệt' },
                ]}
                onChange={(values) => {
                  setStatus(values);
                  setPage(1);
                }}
              />
              <FilterMultiSelect
                label="Số lượng tồn kho"
                placeholder="Mọi tồn kho"
                clearLabel="Bỏ lựa chọn"
                values={stock}
                options={stockLevels.map((level) => ({
                  value: String(level),
                  label: level === 0 ? 'Tồn 0 (hết hàng)' : `Tồn ${level}`,
                }))}
                onChange={(values) => {
                  setStock(values);
                  setPage(1);
                }}
              />
              <select
                className={`${inputClassName} catalog-size-select`}
                aria-label="Số sản phẩm mỗi trang"
                value={size ?? 'fit'}
                onChange={(event) => {
                  const next = event.target.value as ListSize;
                  setSize(next);
                  rememberSize(next);
                }}
              >
                <option value="fit">Vừa màn hình</option>
                <option value="50">50 mỗi trang</option>
                <option value="100">100 mỗi trang</option>
                <option value="all">Hiện tất cả</option>
              </select>
              <Link href="/admin/products/new" className="catalog-create-button">
                + {t('create')}
              </Link>
            </>
          }
          columns={columns}
          data={products}
          rowKey={(product) => product.id}
          loading={loading}
          emptyText={failed ? ux('loadFailed') : t('empty')}
          onRowClick={(product) => {
            keepPlace();
            router.push(`/admin/products/${product.id}`);
          }}
          sort={sort}
          onSortChange={(nextSort) => {
            setSort(nextSort);
            setPage(1);
          }}
          pagination={pagination}
          onPageChange={setPage}
        />
      </div>
      <ProductBulkActions
        selected={Object.values(selected)}
        onClear={() => setSelected({})}
        onFinished={() => {
          setSelected({});
          setRetry((value) => value + 1);
        }}
      />
    </div>
  );
};

export default ProductList;
