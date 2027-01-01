import { type LoaderFunctionArgs, useLoaderData, useLocation, useNavigation, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { readPeriod } from '../../../lib/dates/period';
import { loadSession } from '../../session/utils/session';
import { AttentionBoard, loadAttention, QuickLinks } from '../components/attention';
import { BusinessResults, ReportDownload } from '../components/business-results';
import { DashboardBand } from '../components/dashboard-band';
import { pendingArea } from '../components/figure';
import { HeadlineFigures } from '../components/headline-figures';
import { dayText, loadBusinessReport } from '../utils/report';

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

/** The address this page is about to show, while the figures of another period are on their way. */
const useNextSearch = (): URLSearchParams | null => {
  const { pathname } = useLocation();
  const { state, location } = useNavigation();
  return state === 'loading' && location.pathname === pathname ? new URLSearchParams(location.search) : null;
};

export const Page = () => {
  const data = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const nextSearch = useNextSearch();
  if (!data) return null;
  const { session, attention, report } = data;
  // The pressed button answers the click at once; the figures follow.
  const period = nextSearch ? readPeriod(nextSearch) : data.period;

  if (!report)
    return (
      <div className="animate-rise space-y-6 text-mist-ink">
        <DashboardBand session={session} period={null} />
        <AttentionBoard attention={attention} role={session.role} isWide />
        <QuickLinks role={session.role} />
      </div>
    );

  return (
    <div {...pendingArea(nextSearch !== null)} className="group/figures animate-rise space-y-6 text-mist-ink">
      <DashboardBand session={session} period={period} />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">Kết quả kinh doanh</h2>
          <ReportDownload report={report} />
        </div>
        <PeriodFilter
          look="mist"
          period={period}
          onChange={({ from, to }) => {
            setSearch({ from, to }, { preventScrollReset: true });
          }}
        />
        <p className="text-sm text-mist-muted tabular-nums">
          {dayText(report.from)} đến {dayText(report.to)}, so với {dayText(report.previousFrom)} đến{' '}
          {dayText(report.previousTo)}
        </p>
        <p role="status" className="sr-only">
          {nextSearch ? 'Đang tải số liệu của kỳ mới' : ''}
        </p>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22.5rem)]">
        {/* On a phone the work of the day comes before the figures. */}
        <div className="xl:col-start-2 xl:row-start-1">
          <AttentionBoard attention={attention} role={session.role} />
        </div>
        <div className="min-w-0 xl:col-start-1 xl:row-start-1">
          <HeadlineFigures report={report} />
        </div>
      </div>
      <QuickLinks role={session.role} />
      <BusinessResults report={report} />
    </div>
  );
};
