import { ListPage, Tabs } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { CustomersTab } from '../components/customers-tab';
import { loadMonths, MonthsTab } from '../components/months-tab';
import { OrdersTab } from '../components/orders-tab';
import { ProductsTab } from '../components/products-tab';
import { loadCustomerStatistics, loadPlacedOrders, loadProductStatistics } from '../utils/statistics';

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

export const Page = () => {
  const { period, data } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();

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
      subtitle="Tính theo ngày đặt đơn. Doanh thu theo ngày giao có ở bảng điều hành."
    >
      <Tabs
        listLabel="Mục thống kê"
        value={data.tab}
        onValueChange={(tab) => {
          setSearch({ tab, from: period.from, to: period.to });
        }}
        items={(Object.keys(TABS) as Tab[]).map((key) => ({
          value: key,
          label: TABS[key],
          content: (
            <div className="space-y-6">
              {key === 'months' ? null : (
                <PeriodFilter
                  key={`${period.from} ${period.to}`}
                  period={period}
                  onChange={({ from, to }) => {
                    setSearch({ tab: key, from, to }, { preventScrollReset: true });
                  }}
                />
              )}
              {contentOf()}
            </div>
          ),
        }))}
      />
    </ListPage>
  );
};
