import { type LoaderFunctionArgs, useLoaderData, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { readPeriod } from '../../../lib/dates/period';
import { loadSession } from '../../session/utils/session';
import { AttentionBoard, loadAttention } from '../components/attention';
import { BusinessResults } from '../components/business-results';
import { DashboardBand } from '../components/dashboard-band';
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
    <div className="space-y-5">
      <DashboardBand session={session} report={report} />
      <AttentionBoard attention={attention} role={session.role} />
      {report ? (
        <section aria-labelledby="results" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="results" className="text-base font-semibold">
              Kết quả kinh doanh
            </h2>
          </div>
          <PeriodFilter
            key={`${period.from} ${period.to}`}
            period={period}
            onChange={({ from, to }) => {
              setSearch({ from, to }, { preventScrollReset: true });
            }}
          />
          <BusinessResults report={report} isSummarised />
        </section>
      ) : null}
    </div>
  );
};
