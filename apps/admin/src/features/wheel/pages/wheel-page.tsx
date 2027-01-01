import { WHEEL_SPIN_COST_POINTS } from '@mu/domain';
import { ListPage, Tabs } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { type IPeriod, readPeriod } from '../../../lib/dates/period';
import { PrizesTab } from '../components/prizes-tab';
import { StatisticsTab } from '../components/statistics-tab';
import { loadWheel } from '../utils/wheel';

const STATISTICS = 'statistics';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const period = readPeriod(new URL(request.url).searchParams);
  return { period, ...(await loadWheel(period)) };
};

export const Page = () => {
  const { period, prizes, statistics } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const [search, setSearch] = useSearchParams();
  const tab = search.get('tab') === STATISTICS ? STATISTICS : 'prizes';
  const showStatistics = ({ from, to }: IPeriod): void => {
    setSearch({ tab: STATISTICS, from, to });
  };

  return (
    <ListPage
      title="Vòng quay may mắn"
      subtitle={`Mỗi thành viên được quay một lượt mỗi ngày với ${WHEEL_SPIN_COST_POINTS} điểm.`}
    >
      <Tabs
        listLabel="Mục vòng quay"
        value={tab}
        onValueChange={(next) => {
          if (next === STATISTICS) showStatistics(period);
          else setSearch({});
        }}
        items={[
          {
            value: 'prizes',
            label: 'Giải thưởng',
            content: <PrizesTab prizes={prizes} onSaved={revalidate} />,
          },
          {
            value: STATISTICS,
            label: 'Thống kê',
            content: (
              <div className="space-y-4">
                <PeriodFilter key={`${period.from} ${period.to}`} period={period} onChange={showStatistics} />
                <StatisticsTab statistics={statistics} />
              </div>
            ),
          },
        ]}
      />
    </ListPage>
  );
};
