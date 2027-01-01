import { Button, cn, Icon, ListPage, Tabs } from '@mu/ui';
import {
  type LoaderFunctionArgs,
  type ShouldRevalidateFunction,
  useLoaderData,
  useLocation,
  useNavigation,
  useSearchParams,
} from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { downloadCsv } from '../../../lib/utils/csv';
import { CustomersTab } from '../components/customers-tab';
import { loadMonths, MonthsTab } from '../components/months-tab';
import { OperationsTab } from '../components/operations-tab';
import { OverviewTab } from '../components/overview-tab';
import { ProductsTab } from '../components/products-tab';
import { PromotionsTab } from '../components/promotions-tab';
import { SalesTab } from '../components/sales-tab';
import { dayText } from '../utils/report';
import { loadCustomerStatistics, loadPlacedOrders, loadProductStatistics } from '../utils/statistics';
import { allRows, customerRows, placedOrderRows, productStatisticsRows } from '../utils/statistics-file';

const TABS = {
  overview: 'Tổng quan',
  sales: 'Doanh thu',
  products: 'Sản phẩm',
  customers: 'Khách hàng',
  promotions: 'Khuyến mãi',
  operations: 'Vận hành',
  months: 'Nhiều tháng',
} as const;
type Tab = keyof typeof TABS;
const isTab = (value: string | null): value is Tab => value !== null && Object.hasOwn(TABS, value);

const loadTab = async (tab: Tab, period: IPeriod, search: URLSearchParams) => {
  switch (tab) {
    case 'overview': {
      const [orders, products, customers] = await Promise.all([
        loadPlacedOrders(period),
        loadProductStatistics(period),
        loadCustomerStatistics(period),
      ]);
      return { tab, report: orders, products, customers };
    }
    case 'customers':
    case 'promotions': {
      const [orders, report] = await Promise.all([loadPlacedOrders(period), loadCustomerStatistics(period)]);
      return { tab, orders, report };
    }
    case 'sales':
    case 'operations':
      return { tab, report: await loadPlacedOrders(period) };
    case 'products':
      return { tab, report: await loadProductStatistics(period) };
    case 'months':
      return { tab, report: await loadMonths(search) };
  }
};
type TabData = Awaited<ReturnType<typeof loadTab>>;

/** The figures of the open tab as a file; the overview takes all of them. */
const fileOf = (data: TabData) => {
  switch (data.tab) {
    case 'overview':
      return { name: 'thong-ke', rows: () => allRows(data.report, data.products, data.customers) };
    case 'sales':
    case 'operations':
      return { name: 'don-dat', rows: () => placedOrderRows(data.report) };
    case 'promotions':
      return { name: 'don-dat', rows: () => placedOrderRows(data.orders) };
    case 'products':
      return { name: 'san-pham', rows: () => productStatisticsRows(data.report) };
    case 'customers':
      return { name: 'khach-hang', rows: () => customerRows(data.report, data.report.customers) };
    case 'months':
      return null;
  }
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const asked = search.get('tab');
  const period = readPeriod(search);
  return { period, data: await loadTab(isTab(asked) ? asked : 'overview', period, search) };
};

const LOADED_BY = ['tab', 'from', 'to', 'months'];

/** The group of customers is chosen from the loaded list; everything else in the address asks the server. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.href === nextUrl.href ||
  currentUrl.pathname !== nextUrl.pathname ||
  LOADED_BY.some((key) => currentUrl.searchParams.get(key) !== nextUrl.searchParams.get(key));

export const Page = () => {
  const { period, data } = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const { pathname } = useLocation();
  // The figures of other days are on their way; the ones on the screen grow paler until then.
  const isPending = useNavigation().location?.pathname === pathname;

  const subtitle =
    data.tab === 'months'
      ? 'So sánh nhiều tháng gần đây và tổng hợp từ khi mở cửa hàng.'
      : `${dayText(data.report.from)} đến ${dayText(data.report.to)}, so với ${dayText(data.report.previousFrom)} đến ${dayText(data.report.previousTo)} · Tính theo ngày đặt đơn.`;

  const file = fileOf(data);
  const download = (): void => {
    if (file) downloadCsv(`${file.name}_${period.from}_${period.to}.csv`, file.rows());
  };

  const contentOf = () => {
    switch (data.tab) {
      case 'overview':
        return <OverviewTab orders={data.report} products={data.products} customers={data.customers} />;
      case 'sales':
        return <SalesTab report={data.report} />;
      case 'products':
        return <ProductsTab report={data.report} />;
      case 'customers':
        return <CustomersTab orders={data.orders} report={data.report} />;
      case 'promotions':
        return <PromotionsTab orders={data.orders} points={data.report.points} />;
      case 'operations':
        return <OperationsTab report={data.report} />;
      case 'months':
        return (
          <MonthsTab
            {...data.report}
            onMonthsChange={(months) => {
              setSearch({ tab: 'months', months });
            }}
          />
        );
    }
  };

  return (
    <ListPage
      title="Thống kê và báo cáo"
      subtitle={subtitle}
      actions={
        data.tab === 'months' ? undefined : (
          <>
            <PeriodFilter
              period={period}
              align="end"
              onChange={({ from, to }) => {
                const group = search.get('group');
                setSearch({ tab: data.tab, from, to, ...(group !== null && { group }) }, { preventScrollReset: true });
              }}
            />
            <Button variant="mist" leadingIcon={<Icon name="download" size={16} />} onClick={download}>
              Tải báo cáo (CSV)
            </Button>
          </>
        )
      }
    >
      <Tabs
        listLabel="Mục thống kê"
        value={data.tab}
        aria-busy={isPending}
        panelClassName={cn('transition-opacity duration-250 ease-mu', isPending && 'opacity-45')}
        onValueChange={(tab) => {
          setSearch({ tab, from: period.from, to: period.to });
        }}
        items={(Object.keys(TABS) as Tab[]).map((key) => ({
          value: key,
          label: TABS[key],
          content: key === data.tab ? contentOf() : <></>,
        }))}
      />
    </ListPage>
  );
};
