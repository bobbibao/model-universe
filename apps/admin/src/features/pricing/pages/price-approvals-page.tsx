import { Button, DataTable, FilterBar, type IDataTableColumn, ListPage, Money, StatCard, StatusBadge } from '@mu/ui';
import { useMemo, useRef, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { useSearchText } from '../../../hooks/use-search-text';
import { paginationOf } from '../../../lib/utils/list-size';
import { loadSession } from '../../session/utils/session';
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

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readPriceQuery(new URL(request.url).searchParams);
  const [session, prices] = await Promise.all([loadSession(), loadPrices(query)]);
  return { query, prices, userId: session?.id ?? 0 };
};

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
  const { query, prices, userId } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const isLoading = useNavigation().state === 'loading';
  const pageContainer = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<number>();
  const { items, summary } = prices;
  const opened = items.find(({ id }) => id === openId);

  useReturnFocus(opened !== undefined, pageContainer);

  const show = (change: Partial<IPriceQuery>): void => {
    setSearch(priceSearch({ ...query, page: 1, ...change }), { replace: 'q' in change });
  };
  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const columns = useMemo<readonly IDataTableColumn<ProductPrices>[]>(
    () => [
      ...COLUMNS,
      {
        key: 'actions',
        header: <span className="sr-only">Thao tác</span>,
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
      stats={
        <nav aria-label="Cần xem" className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          {FIGURES.map(({ filter, label, iconName }) => {
            const isShown = query.filter === filter;
            const count = summary[filter ?? 'products'];
            return (
              <Link
                key={label}
                to={{ search: new URLSearchParams(priceSearch({ ...query, page: 1, filter })).toString() }}
                aria-current={isShown ? 'true' : undefined}
                className="block rounded-card"
              >
                <StatCard
                  label={label}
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
        pagination={paginationOf(prices)}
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
          onSaved={revalidate}
          onClose={() => {
            setOpenId(undefined);
          }}
        />
      ) : null}
    </ListPage>
  );
};
