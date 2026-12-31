import { Button, ListPage, SearchBox, Tabs } from '@mu/ui';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { CostTypesTab } from '../components/cost-types-tab';
import { DifferencesTab } from '../components/differences-tab';
import { ExpenseFilters } from '../components/expense-filters';
import { ExpensesTab } from '../components/expenses-tab';
import {
  FINANCE_TABS,
  financeSearch,
  type FinanceTab,
  type IFinanceQuery,
  loadFinance,
  readFinanceQuery,
} from '../utils/finance-query';
import { OrderReviewsTab } from '../components/order-reviews-tab';
import { PlannedTab } from '../components/planned-tab';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readFinanceQuery(new URL(request.url).searchParams);
  return { query, data: await loadFinance(query) };
};

export const Page = () => {
  const { query, data } = useLoaderData<typeof loader>();
  const { tab, from, to } = query;
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const isLoading = useNavigation().state === 'loading';

  const show = (next: Partial<IFinanceQuery>): void => {
    setSearch(financeSearch({ ...query, page: 1, ...next }), { replace: 'q' in next && !('tab' in next) });
  };
  const changePage = (page: number): void => {
    show({ page });
  };

  const contentOf = () => {
    switch (data.tab) {
      case 'expenses':
        return (
          <ExpensesTab
            {...data}
            isLoading={isLoading}
            onPageChange={changePage}
            onSaved={revalidate}
            toolbar={<ExpenseFilters query={query} isLoading={isLoading} onChange={show} />}
          />
        );
      case 'planned':
        return <PlannedTab {...data} onSaved={revalidate} />;
      case 'types':
        return <CostTypesTab types={data.types} onSaved={revalidate} />;
      case 'orders':
        return (
          <OrderReviewsTab
            orders={data.orders}
            isLoading={isLoading}
            onPageChange={changePage}
            onSaved={revalidate}
            toolbar={
              <SearchBox
                className="w-full sm:w-64"
                aria-label="Tìm đơn để đối soát"
                placeholder="Mã đơn hoặc tên người nhận"
                key={query.q}
                defaultValue={query.q}
                onSearchSubmit={(q) => {
                  show({ q: q.trim() });
                }}
                onClear={() => {
                  if (query.q) show({ q: '' });
                }}
              />
            }
          />
        );
      case 'differences':
        return <DifferencesTab differences={data.differences} />;
    }
  };

  const hasPeriod = tab === 'expenses' || tab === 'orders';

  return (
    <ListPage
      title="Chi phí và đối soát"
      subtitle="Ghi chi phí, đối soát giá vốn của từng đơn và xem nơi sổ sách chưa khớp."
      actions={
        <Button asChild size="sm" variant="secondary">
          <Link to="/dashboard">Về bảng điều hành</Link>
        </Button>
      }
    >
      <div className="space-y-4">
        {hasPeriod ? <PeriodFilter key={`${from} ${to}`} period={{ from, to }} onChange={show} /> : null}
        <Tabs
          listLabel="Mục tài chính"
          value={tab}
          onValueChange={(next) => {
            show({ tab: next as FinanceTab, q: '' });
          }}
          items={(Object.keys(FINANCE_TABS) as FinanceTab[]).map((key) => ({
            value: key,
            label: FINANCE_TABS[key],
            content: contentOf(),
          }))}
        />
      </div>
    </ListPage>
  );
};
