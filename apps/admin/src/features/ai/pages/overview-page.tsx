import { ListPage, StatCard } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { loadWaitingProposals } from '../../shell/utils/waiting-proposals';
import { AssistantOverview, loadOverview } from '../components/assistant-overview';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const [overview, waiting] = await Promise.all([
    loadOverview(new URL(request.url).searchParams),
    loadWaitingProposals(),
  ]);
  return { overview, waiting };
};

/** The first page of the AI area: what waits for a person, then what the assistant did and cost. */
export const Page = () => {
  const { overview, waiting } = useLoaderData<typeof loader>();
  const { state, revalidate } = useRevalidator();
  const [, setSearch] = useSearchParams();
  return (
    <ListPage
      title="Tổng quan AI"
      banner={
        waiting.problem ? (
          <LoadProblem isLoading={state === 'loading'} onRetry={() => void revalidate()}>
            {waiting.problem}
          </LoadProblem>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        <Link to="/ai/inbox" className="block rounded-card sm:max-w-xs">
          <StatCard
            label="Đề xuất chờ duyệt"
            value={waiting.count ?? '—'}
            detail={waiting.count === undefined ? 'Không kiểm tra được dịch vụ AI' : 'Mở hộp phê duyệt'}
            iconName="spark"
            tone={waiting.count ? 'warning' : 'default'}
          />
        </Link>
        <AssistantOverview
          overview={overview}
          onDaysChange={(days) => {
            setSearch(days === null ? {} : { days: String(days) });
          }}
        />
      </div>
    </ListPage>
  );
};
