import { Button, ListPage, Tabs, useToast } from '@mu/ui';
import { useState } from 'react';
import {
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { problemMessage } from '../../../lib/api/api-problem';
import { dayText } from '../../reports/utils/report';
import { ExpenseModal } from '../../finance/components/expense-modal';
import type { CostType } from '../../finance/utils/cost';
import { listTypes } from '../../finance/utils/finance-query';
import type { IAdminSession } from '../../session/utils/session';
import { BookTab } from '../components/book-tab';
import { CapitalModal } from '../components/capital-modal';
import { OverviewTab } from '../components/overview-tab';
import { WeeksTab } from '../components/weeks-tab';
import {
  CAPITAL_TABS,
  capitalSearch,
  type CapitalTab,
  type ICapitalQuery,
  loadCapital,
  readCapitalQuery,
} from '../utils/capital-query';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readCapitalQuery(new URL(request.url).searchParams);
  return { query, data: await loadCapital(query) };
};

export const Page = () => {
  const { query, data } = useLoaderData<typeof loader>();
  const { name } = useOutletContext<IAdminSession>();
  const { tab, from, to, kind } = query;
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const isLoading = useNavigation().state === 'loading';
  const [isFilterOpen, setFilterOpen] = useState(false);
  const [isAddingCapital, setIsAddingCapital] = useState(false);
  const [expenseTypes, setExpenseTypes] = useState<readonly CostType[]>();

  const show = (next: Partial<ICapitalQuery>): void => {
    setSearch(capitalSearch({ ...query, page: 1, ...next }));
  };
  const openExpense = async (): Promise<void> => {
    try {
      setExpenseTypes(await listTypes());
    } catch (error) {
      notify({ tone: 'danger', title: problemMessage(error) });
    }
  };

  const contentOf = () => {
    switch (data.tab) {
      case 'overview':
        return (
          <OverviewTab
            {...data}
            isLoading={isLoading}
            onUnitChange={(unit) => {
              show({ unit });
            }}
          />
        );
      case 'weeks':
        return <WeeksTab weeks={data.weeks} isLoading={isLoading} />;
      case 'book':
        return (
          <BookTab
            book={data.book}
            kind={kind}
            isLoading={isLoading}
            onKindChange={(next) => {
              show({ kind: next });
            }}
            onPageChange={(page) => {
              show({ page });
            }}
            onSaved={revalidate}
          />
        );
    }
  };

  return (
    <ListPage
      title="Vốn và lợi nhuận"
      subtitle="Chỉ chủ cửa hàng xem được."
      actions={
        <span className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              setIsAddingCapital(true);
            }}
          >
            Nhập vốn
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void openExpense()}>
            Ghi khoản chi
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              show({ tab: 'weeks' });
            }}
          >
            Chốt lợi nhuận tuần
          </Button>
        </span>
      }
    >
      <div className="space-y-4">
        <div key={`${from} ${to}`}>
          <Button
            size="sm"
            variant="secondary"
            className="w-full sm:hidden"
            aria-expanded={isFilterOpen}
            onClick={() => {
              setFilterOpen(!isFilterOpen);
            }}
          >
            {dayText(from)} – {dayText(to)} · {isFilterOpen ? 'Thu gọn' : 'Đổi kỳ'}
          </Button>
          <div className={isFilterOpen ? 'mt-3 sm:mt-0' : 'hidden sm:block'}>
            <PeriodFilter
              period={{ from, to }}
              onChange={(period) => {
                setFilterOpen(false);
                show(period);
              }}
            />
          </div>
        </div>
        <Tabs
          listLabel="Mục vốn và lợi nhuận"
          value={tab}
          onValueChange={(next) => {
            show({ tab: next as CapitalTab, kind: undefined });
          }}
          items={(Object.keys(CAPITAL_TABS) as CapitalTab[]).map((key) => ({
            value: key,
            label: CAPITAL_TABS[key],
            content: contentOf(),
          }))}
        />
      </div>
      {isAddingCapital ? (
        <CapitalModal
          ownerName={name}
          onSaved={revalidate}
          onClose={() => {
            setIsAddingCapital(false);
          }}
        />
      ) : null}
      {expenseTypes ? (
        <ExpenseModal
          types={expenseTypes}
          onSaved={revalidate}
          onClose={() => {
            setExpenseTypes(undefined);
          }}
        />
      ) : null}
    </ListPage>
  );
};
