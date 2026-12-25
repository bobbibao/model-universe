import { Button, ListPage, Tabs } from '@mu/ui';
import { type LoaderFunctionArgs, type ShouldRevalidateFunction, useLoaderData, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { downloadCsv } from '../../../lib/utils/csv';
import { CustomersTab } from '../components/customers-tab';
import { loadMonths, MonthsTab } from '../components/months-tab';
import { OrdersTab } from '../components/orders-tab';
import { ProductsTab } from '../components/products-tab';
import { dayText } from '../utils/report';
import { loadCustomerStatistics, loadPlacedOrders, loadProductStatistics } from '../utils/statistics';
import { customerRows, placedOrderRows, productStatisticsRows } from '../utils/statistics-file';

const TABS = {
  orders: 'Đơn đặt và khách ghé',
  products: 'Sản phẩm',
  customers: 'Khách hàng',
  months: 'Nhiều tháng',
} as const;
type Tab = keyof typeof TABS;
const isTab = (value: string | null): value is Tab => value !== null && Object.hasOwn(TABS, value);

const loadTab = async (tab: Tab, period: IPeriod, search: URLSearchParams) => {
  switch (tab) {
    case 'orders':
      return { tab, report: await loadPlacedOrders(period) };
    case 'products':
      return { tab, report: await loadProductStatistics(period) };
    case 'customers':
      return { tab, report: await loadCustomerStatistics(period) };
    case 'months':
      return { tab, report: await loadMonths(search) };
  }
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const asked = search.get('tab');
  const period = readPeriod(search);
  return { period, data: await loadTab(isTab(asked) ? asked : 'orders', period, search) };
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

  const subtitle =
    data.tab === 'months'
      ? 'So sánh nhiều tháng gần đây và tổng hợp từ khi mở cửa hàng.'
      : `${dayText(data.report.from)} đến ${dayText(data.report.to)}, so với ${dayText(data.report.previousFrom)} đến ${dayText(data.report.previousTo)} · Tính theo ngày đặt đơn.`;

  const downloadAction = (() => {
    switch (data.tab) {
      case 'orders':
        return () => {
          downloadCsv(`don-dat_${data.report.from}_${data.report.to}.csv`, placedOrderRows(data.report));
        };
      case 'products':
        return () => {
          downloadCsv(`san-pham_${data.report.from}_${data.report.to}.csv`, productStatisticsRows(data.report));
        };
      case 'customers':
        return () => {
          downloadCsv(
            `khach-hang_${data.report.from}_${data.report.to}.csv`,
            customerRows(data.report, data.report.customers),
          );
        };
      case 'months':
        return null;
    }
  })();

  const contentOf = () => {
    switch (data.tab) {
      case 'orders':
        return <OrdersTab report={data.report} />;
      case 'products':
        return <ProductsTab report={data.report} />;
      case 'customers':
        return <CustomersTab report={data.report} />;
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
        downloadAction ? (
          <Button size="sm" variant="secondary" onClick={downloadAction}>
            Tải báo cáo (CSV)
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {data.tab === 'months' ? null : (
          <PeriodFilter
            key={`${period.from} ${period.to}`}
            period={period}
            onChange={({ from, to }) => {
              const group = search.get('group');
              setSearch({ tab: data.tab, from, to, ...(group !== null && { group }) }, { preventScrollReset: true });
            }}
          />
        )}
        <Tabs
          listLabel="Mục thống kê"
          value={data.tab}
          onValueChange={(tab) => {
            setSearch({ tab, from: period.from, to: period.to });
          }}
          items={(Object.keys(TABS) as Tab[]).map((key) => ({
            value: key,
            label: TABS[key],
            content: contentOf(),
          }))}
        />
      </div>
    </ListPage>
  );
};
