import { ListPage } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { readPeriod } from '../../../lib/dates/period';
import { loadSession } from '../../session/utils/session';
import { AttentionBoard, loadAttention } from '../components/attention';
import { BusinessResults } from '../components/business-results';
import { loadBusinessReport } from '../utils/report';

/** Staff get the work of the day; what the shop earns is for an admin. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const session = await loadSession({ request });
  // Signed out meanwhile: the frame around the page sends them to the sign-in.
  if (!session) return null;
  const period = readPeriod(new URL(request.url).searchParams);
  const [attention, report] = await Promise.all([
    loadAttention(session),
    session.role === 'ADMIN' ? loadBusinessReport(period) : null,
  ]);
  return { session, period, attention, report };
};

export const Page = () => {
  const data = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  if (!data) return null;
  const { session, period, attention, report } = data;
  return (
    <ListPage title="Bảng điều hành" subtitle={`Chào ${session.name}`}>
      <div className="space-y-8">
        <section aria-labelledby="attention" className="space-y-4">
          <h2 id="attention" className="text-lg font-semibold">
            Việc cần xử lý
          </h2>
          <AttentionBoard attention={attention} role={session.role} />
        </section>
        {report ? (
          <section aria-labelledby="results" className="space-y-4">
            <h2 id="results" className="text-lg font-semibold">
              Kết quả kinh doanh
            </h2>
            <PeriodFilter
              key={`${period.from} ${period.to}`}
              period={period}
              onChange={({ from, to }) => {
                setSearch({ from, to }, { preventScrollReset: true });
              }}
            />
            <BusinessResults report={report} />
          </section>
        ) : null}
      </div>
    </ListPage>
  );
};
