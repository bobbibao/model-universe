import { Button, DataTable, FilterBar, type IDataTableColumn, ListPage, Money, StatCard, StatusBadge } from '@mu/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { useSearchText } from '../../../hooks/use-search-text';
import { paginationOf } from '../../../lib/utils/list-size';
import type { IAdminSession } from '../../session/utils/session';
import {
  FILTER_LABELS,
  FILTERS,
  type IPriceQuery,
  loadPrices,
  priceSearch,
  type ProductPrices,
  readPriceQuery,
} from '../utils/price';
import { PriceRecordsModal } from '../components/price-records-modal';

const COLUMNS: readonly IDataTableColumn<ProductPrices>[] = [
  {
    key: 'name',
    header: 'Sản phẩm',
    isEssential: true,
    className: 'min-w-52',
    render: ({ name, sku }) => (
      <>
        <span className="line-clamp-1 font-medium">{name}</span>
        <span className="block text-xs text-muted dark:text-bodydark">{sku}</span>
      </>
    ),
  },
  {
    key: 'sellingPriceVnd',
    header: 'Giá bán thực S',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ sellingPriceVnd, sellingPriceApprovedAt }) =>
      sellingPriceVnd === null ? (
        'Chưa có'
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <Money amountVnd={sellingPriceVnd} size="sm" />
          <StatusBadge
            status={sellingPriceApprovedAt ? 'settled' : 'warning'}
            label={sellingPriceApprovedAt ? 'Đã duyệt' : 'Chờ duyệt'}
          />
        </div>
      ),
  },
  {
    key: 'listPriceVnd',
    header: 'Giá web R',
    className: 'whitespace-nowrap',
    render: ({ listPriceVnd, isMismatched }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <Money amountVnd={listPriceVnd} size="sm" />
        {isMismatched ? <StatusBadge status="danger" label="Lệch S" /> : null}
      </div>
    ),
  },
  {
    key: 'unitCostVnd',
    header: 'Giá vốn kiểm tra',
    className: 'whitespace-nowrap',
    render: ({ unitCostVnd, importPriceVnd, costs }) => {
      const approved = costs.find(({ status }) => status === 'APPROVED');
      return (
        <>
          {unitCostVnd > 0 ? <Money amountVnd={unitCostVnd} size="sm" /> : 'Chưa có'}
          <span className="block text-xs text-muted dark:text-bodydark">
            {approved ? `Hồ sơ bản ${approved.version}` : importPriceVnd > 0 ? 'Theo giá nhập' : ''}
          </span>
        </>
      );
    },
  },
  {
    key: 'costs',
    header: 'Chờ duyệt',
    className: 'whitespace-nowrap',
    render: ({ costs }) => {
      const count = costs.filter(({ status }) => status === 'DRAFT').length;
      return count > 0 ? <StatusBadge status="warning" label={`${count} đề xuất`} /> : '—';
    },
  },
];

/** The other filters show prices that somebody has to look at. */
const isWork = (filter: IPriceQuery['filter']): boolean => filter !== undefined && filter !== 'soldAtSellingPrice';

const FIGURES = [
  { filter: undefined, label: 'Tất cả sản phẩm', iconName: 'box' },
  ...FILTERS.map((filter) => ({
    filter,
    label: FILTER_LABELS[filter],
    iconName: isWork(filter) ? ('alert' as const) : ('check' as const),
  })),
] as const;

const figureTone = (isShown: boolean, isWaiting: boolean) => {
  if (isShown) return 'lead';
  return isWaiting ? 'warning' : 'default';
};

export const Page = () => {
  const { id: userId } = useOutletContext<IAdminSession>();
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<number>();

  const query = readPriceQuery(search);
  const show = (change: Partial<IPriceQuery>, replace = false): void => {
    setSearch(priceSearch({ ...query, page: 1, ...change }), { replace: replace || 'q' in change });
  };
  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const {
    data: prices,
    isLoading,
    problem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page: query.page,
    queryKey: JSON.stringify({ q: query.q, filter: query.filter }),
    onPageChange: (page) => {
      show({ page }, true);
    },
    load: (page, perPage) => loadPrices({ ...query, page }, perPage),
  });

  const items = prices?.items ?? [];
  const summary = prices?.summary;
  const opened = items.find(({ id }) => id === openId);

  useEffect(() => {
    if (!isLoading && prices !== undefined && openId !== undefined && !opened) setOpenId(undefined);
  }, [isLoading, prices, openId, opened]);

  useReturnFocus(opened !== undefined, pageContainer);

  const columns = useMemo<readonly IDataTableColumn<ProductPrices>[]>(
    () => [
      ...COLUMNS,
      {
        key: 'actions',
        header: <span className="sr-only">Thao tác</span>,
        isEssential: true,
        render: ({ id, name }) => (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Xem và duyệt ${name}`}
            onClick={() => {
              setOpenId(id);
            }}
          >
            Xem và duyệt
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Duyệt giá và giá vốn"
      banner={
        problem ? (
          <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
            {problem}
          </LoadProblem>
        ) : undefined
      }
      stats={
        <nav aria-label="Cần xem" className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {FIGURES.map(({ filter, label, iconName }) => {
            const isShown = query.filter === filter;
            const count = summary?.[filter ?? 'products'] ?? 0;
            return (
              <Link
                key={label}
                to={{ search: new URLSearchParams(priceSearch({ ...query, page: 1, filter })).toString() }}
                aria-current={isShown ? 'true' : undefined}
                className="block rounded-card"
              >
                <StatCard
                  label={label}
                  isLoading={!summary}
                  value={count}
                  iconName={iconName}
                  tone={figureTone(isShown, isWork(filter) && count > 0)}
                  className="h-full"
                />
              </Link>
            );
          })}
        </nav>
      }
      filters={
        <FilterBar
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tên hoặc SKU"
          isSearchLoading={isLoading}
        />
      }
    >
      <DataTable
        columns={columns}
        data={items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có sản phẩm nào khớp."
        pagination={prices ? paginationOf(prices) : undefined}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-prices"
        labels={{ tableRegion: 'Giá của sản phẩm', recordCount: (count) => `${count} sản phẩm` }}
      />
      {opened ? (
        <PriceRecordsModal
          product={opened}
          userId={userId}
          onSaved={reload}
          onClose={() => {
            setOpenId(undefined);
          }}
        />
      ) : null}
    </ListPage>
  );
};
