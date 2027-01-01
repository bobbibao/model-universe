import { Arrive } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useLocation, useNavigation, useSearchParams } from 'react-router';
import { PeriodFilter } from '../../../components/filters/period-filter';
import { readPeriod } from '../../../lib/dates/period';
import { loadSession } from '../../session/utils/session';
import { AttentionBoard, loadAttention, QuickLinks, waitingWork } from '../components/attention';
import { BusinessResults, ReportDownload } from '../components/business-results';
import { DashboardBand } from '../components/dashboard-band';
import { pendingArea } from '../components/figure';
import { HeadlineFigures } from '../components/headline-figures';
import { loadWaitingRequests, WaitingRequestsBoard } from '../components/waiting-requests';
import { loadBusinessReport } from '../utils/report';

/** Staff get the work of the day; what the shop earns is for an admin. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const session = await loadSession({ request });
  // Signed out meanwhile: the frame around the page sends them to the sign-in.
  if (!session) return null;
  const period = readPeriod(new URL(request.url).searchParams);
  const isAdmin = session.role === 'ADMIN';
  const [attention, report, requests] = await Promise.all([
    loadAttention(session),
    isAdmin ? loadBusinessReport(period) : null,
    isAdmin ? loadWaitingRequests() : null,
  ]);
  return { session, period, attention, report, requests };
};

/** The address this page is about to show, while the figures of another period are on their way. */
const useNextSearch = (): URLSearchParams | null => {
  const { pathname } = useLocation();
  const { state, location } = useNavigation();
  return state === 'loading' && location.pathname === pathname ? new URLSearchParams(location.search) : null;
};

/** What slides in from a side is cut at the edge of the sheet, and the page does not scroll sideways meanwhile. */
const SHEET = '-mx-4 overflow-x-clip px-4 text-mist-ink sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6';

export const Page = () => {
  const data = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const nextSearch = useNextSearch();
  if (!data) return null;
  const { session, attention, report, requests } = data;
  // The pressed button answers the click at once; the figures follow.
  const period = nextSearch ? readPeriod(nextSearch) : data.period;

  const band = (
    <DashboardBand session={session} waitingCount={waitingWork(attention, session.role)}>
      {report ? (
        <PeriodFilter
          align="end"
          period={period}
          onChange={({ from, to }) => {
            setSearch({ from, to }, { preventScrollReset: true });
          }}
        />
      ) : null}
    </DashboardBand>
  );

  if (!report)
    return (
      <div className={`${SHEET} space-y-6`}>
        {band}
        <AttentionBoard attention={attention} role={session.role} isWide />
        <Arrive order={6}>
          <QuickLinks role={session.role} />
        </Arrive>
      </div>
    );

  return (
    <div {...pendingArea(nextSearch !== null)} className={`${SHEET} group/figures space-y-5`}>
      {band}
      <p role="status" className="sr-only">
        {nextSearch ? 'Đang tải số liệu của kỳ mới' : ''}
      </p>
      {requests ? <WaitingRequestsBoard requests={requests} session={session} /> : null}
      <div className="grid gap-x-5 gap-y-4 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,20.5rem)]">
        {/* On a phone the work of the day comes before the figures. */}
        <div className="xl:col-start-2 xl:row-start-1">
          <AttentionBoard attention={attention} role={session.role} />
        </div>
        <div className="min-w-0 xl:col-start-1 xl:row-start-1">
          <HeadlineFigures report={report} action={<ReportDownload report={report} />} />
        </div>
      </div>
      <Arrive>
        <QuickLinks role={session.role} />
      </Arrive>
      <BusinessResults report={report} />
    </div>
  );
};
