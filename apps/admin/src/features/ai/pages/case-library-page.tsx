import { EmptyState, formatDateTime, FormPageSection, ListPage, SearchBox } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { agentClient } from '../utils/agent-server';
import { kindLabel, OUTCOMES, VERDICTS } from '../utils/agent-labels';

const LIMIT = 50;

/** One finished proposal, as the agent remembers it. */
interface ICase {
  readonly kind?: string;
  readonly outcome?: keyof typeof OUTCOMES | null;
  readonly verdict?: keyof typeof VERDICTS | null;
  readonly lessons?: readonly string[];
  readonly closed_at?: string;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  const { items } = await agentClient.store.searchItems(['cases'], { limit: LIMIT, ...(query && { query }) });
  return {
    query,
    cases: items.map(({ key, value, updatedAt }) => ({ key, updatedAt, ...(value as ICase) })),
  };
};

/** What the agent learned from proposals that are over; it looks here before it proposes something alike. */
export const Page = () => {
  const { query, cases } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const search = (text: string): void => {
    setSearch(text.trim() ? { q: text.trim() } : {});
  };

  return (
    <ListPage
      title="Tri thức của AI"
      filters={
        <SearchBox
          defaultValue={query}
          isLoading={isLoading}
          aria-label="Tìm tình huống"
          placeholder="Tìm tình huống tương tự, ví dụ: giảm giá hàng tồn lâu"
          onSearchSubmit={search}
          onClear={() => {
            search('');
          }}
        />
      }
    >
      {cases.length === 0 ? (
        <EmptyState
          iconName="book"
          title="Chưa có tình huống nào"
          description="Các đề xuất đã hoàn tất và bài học AI rút ra sẽ được lưu tại đây."
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {cases.map(({ key, kind, outcome, verdict, lessons = [], closed_at: closedAt, updatedAt }) => (
            <li key={key}>
              <FormPageSection
                title={kindLabel(kind)}
                description={[
                  outcome && OUTCOMES[outcome],
                  verdict && VERDICTS[verdict],
                  formatDateTime(closedAt ?? updatedAt),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {lessons.length > 0 ? (
                  <ul className="list-disc pl-5 text-sm">
                    {lessons.map((lesson) => (
                      <li key={lesson}>{lesson}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted dark:text-bodydark">Chưa rút ra bài học nào.</p>
                )}
              </FormPageSection>
            </li>
          ))}
        </ul>
      )}
    </ListPage>
  );
};
