import type { operations } from '@mu/api-client';
import {
  Badge,
  Button,
  DataTable,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Modal,
  Pagination,
  SearchBox,
  Select,
  useToast,
} from '@mu/ui';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';

type Groups = operations['AdminIncidentsController_list_v1']['responses'][200]['content']['application/json'];
type Group = Groups['items'][number];
type Status = Group['status'];
type Cases = operations['AdminIncidentsController_listCases_v1']['responses'][200]['content']['application/json'];

const CASES_PER_PAGE = 5;
const ALL = 'all';
const REFERENCE = /^[A-Z0-9]{4,12}$/;

const STATUSES = [
  { value: 'open', label: 'Chưa xử lý', tone: 'danger' },
  { value: 'resolved', label: 'Đã xử lý', tone: 'success' },
  { value: 'ignored', label: 'Bỏ qua', tone: 'neutral' },
] as const satisfies readonly { readonly value: Status; readonly label: string; readonly tone: string }[];

const SOURCES: Readonly<Record<Group['latest']['source'], string>> = {
  api: 'Máy chủ',
  browser: 'Trình duyệt',
  worker: 'Việc chạy nền',
};

const StatusBadge = ({ status }: { readonly status: Status }) => {
  const known = STATUSES.find(({ value }) => value === status);
  return <Badge tone={known?.tone ?? 'neutral'}>{known?.label ?? status}</Badge>;
};

const CaseList = ({ groupId }: { readonly groupId: number }) => {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [cases, setCases] = useState<Cases>();
  const [problem, setProblem] = useState<string>();
  useEffect(() => {
    let isGone = false;
    const load = async (): Promise<void> => {
      try {
        const answer = await shopApi.GET('/api/v1/admin/incidents/{incidentGroupId}/cases', {
          params: { path: { incidentGroupId: groupId }, query: { page, perPage: CASES_PER_PAGE } },
        });
        if (!isGone) {
          setProblem(undefined);
          setCases(bodyOf(answer));
        }
      } catch (error) {
        if (!isGone) setProblem(problemMessage(error));
      }
    };
    void load();
    return () => {
      isGone = true;
    };
  }, [groupId, page, attempt]);

  if (problem)
    return (
      <LoadProblem
        onRetry={() => {
          setProblem(undefined);
          setAttempt((count) => count + 1);
        }}
      >
        {problem}
      </LoadProblem>
    );
  if (!cases) return <p role="status">Đang tải…</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4 text-sm">
        {cases.items.map(({ reference, occurredAt, where, message, code, status, userId, role, detail, requestId }) => (
          <li key={`${reference}-${occurredAt}`} className="rounded-control bg-fill p-4 dark:bg-boxdark-2">
            <p className="font-semibold">
              {reference} · {formatDateTime(occurredAt)}
            </p>
            <p className="break-words">{message}</p>
            <p className="text-xs break-all text-muted dark:text-bodydark">
              {[where, status, code, userId === null ? null : `người dùng #${userId}`, role, requestId]
                .filter((part) => part !== null && part !== '')
                .join(' · ')}
            </p>
            {detail ? (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer">Chi tiết kỹ thuật</summary>
                <pre className="mt-1 max-h-72 overflow-auto break-words whitespace-pre-wrap">{detail}</pre>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
      {cases.total > CASES_PER_PAGE ? (
        <Pagination
          page={page}
          totalPages={Math.ceil(cases.total / CASES_PER_PAGE)}
          onPageChange={(nextPage) => {
            setProblem(undefined);
            setPage(nextPage);
          }}
        />
      ) : null}
    </div>
  );
};

/** What broke for somebody, one row per kind of failure. */
export const Page = () => {
  const [searchParams, setSearch] = useSearchParams();
  const typed = searchParams.get('reference')?.trim().toUpperCase() ?? '';
  const validReference = REFERENCE.test(typed) ? typed : undefined;
  const wantedStatus = searchParams.get('status');
  // A quoted code is found whatever became of its failure.
  const status =
    wantedStatus === ALL || (!wantedStatus && validReference)
      ? undefined
      : (STATUSES.find(({ value }) => value === wantedStatus)?.value ?? 'open');
  const page = Math.max(1, Math.trunc(Number(searchParams.get('page'))) || 1);
  const isWrongReference = typed !== '' && !validReference;

  const [reference, setReference] = useState(typed);
  const [syncedTyped, setSyncedTyped] = useState(typed);
  if (typed !== syncedTyped) {
    setSyncedTyped(typed);
    setReference(typed);
  }
  const [opened, setOpened] = useState<Group>();
  const [pendingStatus, setPendingStatus] = useState<Status>();
  const pageContainer = useRef<HTMLElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();

  const search = (
    next: { readonly reference?: string; readonly status?: string; readonly page?: number },
    replace = false,
  ): void => {
    const wanted = next.reference ?? typed;
    setSearch(
      {
        ...(wanted && { reference: wanted }),
        status: next.status ?? status ?? ALL,
        ...(next.page && next.page > 1 && { page: String(next.page) }),
      },
      { replace },
    );
  };

  const {
    data: groups,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: JSON.stringify({ status, reference: validReference }),
    onPageChange: (nextPage) => {
      search({ page: nextPage }, true);
    },
    load: async (requestedPage, perPage) => {
      const query = {
        page: requestedPage,
        perPage,
        ...(status && { status }),
        ...(validReference && { reference: validReference }),
      };
      return bodyOf(await shopApi.GET('/api/v1/admin/incidents', { params: { query } }));
    },
  });

  const change = async ({ id: incidentGroupId }: Group, next: Status): Promise<void> => {
    const body = { status: next };
    await write(async () => {
      setPendingStatus(next);
      try {
        assertDone(
          await shopApi.PUT('/api/v1/admin/incidents/{incidentGroupId}/status', {
            params: { path: { incidentGroupId } },
            headers: headersFor([incidentGroupId, body]),
            body,
          }),
        );
        setOpened(undefined);
        await reload();
        notify({ tone: 'success', title: 'Đã đổi trạng thái sự cố.' });
      } finally {
        setPendingStatus(undefined);
      }
    });
  };

  const columns: readonly IDataTableColumn<Group>[] = [
    {
      key: 'latest',
      header: 'Sự cố',
      isEssential: true,
      className: 'min-w-64',
      render: (group) => (
        <>
          <button
            type="button"
            className="line-clamp-1 cursor-pointer text-left font-medium break-words hover:underline"
            onClick={() => {
              clearProblem();
              setOpened(group);
            }}
          >
            {group.latest.message}
          </button>
          <span className="block line-clamp-1 text-xs break-all text-muted dark:text-bodydark">
            {SOURCES[group.latest.source]} · {group.latest.where}
          </span>
        </>
      ),
    },
    {
      key: 'reference',
      header: 'Mã gần nhất',
      className: 'whitespace-nowrap',
      render: ({ latest }) => latest.reference,
    },
    { key: 'incidentCount', header: 'Số lần' },
    {
      key: 'lastSeenAt',
      header: 'Gần nhất',
      className: 'whitespace-nowrap',
      render: ({ lastSeenAt }) => formatDateTime(lastSeenAt),
    },
    { key: 'status', header: 'Trạng thái', render: (group) => <StatusBadge status={group.status} /> },
  ];

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Sự cố kỹ thuật"
      banner={
        isWrongReference || loadProblem ? (
          <div className="space-y-2">
            {isWrongReference ? (
              <Alert>
                Mã sự cố gồm 4 đến 12 chữ cái và chữ số (ví dụ: AB12CD). Hãy kiểm tra lại mã khách đọc rồi tìm lại.
              </Alert>
            ) : null}
            {loadProblem ? (
              <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
                {loadProblem}
              </LoadProblem>
            ) : null}
          </div>
        ) : undefined
      }
      filters={
        <form
          role="search"
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            search({ reference: reference.trim(), status: ALL });
          }}
        >
          <SearchBox
            className="w-full sm:w-64"
            value={reference}
            onValueChange={setReference}
            onClear={() => {
              search({ reference: '' });
            }}
            placeholder="Mã sự cố khách đọc"
            aria-label="Mã sự cố"
          />
          <Select
            className="w-full sm:w-44"
            aria-label="Trạng thái"
            options={[{ value: ALL, label: 'Tất cả' }, ...STATUSES]}
            value={status ?? ALL}
            onValueChange={(wanted) => {
              search({ status: wanted });
            }}
          />
          <Button size="sm" type="submit">
            Tìm
          </Button>
        </form>
      }
    >
      <DataTable
        columns={columns}
        data={groups?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có sự cố nào. Các lỗi phát sinh từ máy chủ, trình duyệt hoặc việc chạy nền sẽ hiện tại đây."
        pagination={groups ? paginationOf(groups) : undefined}
        onPageChange={(page) => {
          search({ page });
        }}
        labels={{ tableRegion: 'Sự cố kỹ thuật', recordCount: (count) => `${count} loại sự cố` }}
      />
      {opened ? (
        <Modal
          isOpen
          onOpenChange={() => {
            setOpened(undefined);
          }}
          title="Các lần xảy ra"
          description={`${opened.incidentCount} lần, từ ${formatDateTime(opened.firstSeenAt)}`}
          footer={STATUSES.filter(({ value }) => value !== opened.status).map(({ value }) => (
            <Button
              key={value}
              variant={value === 'resolved' ? 'primary' : 'secondary'}
              isLoading={isBusy && pendingStatus === value}
              disabled={isBusy}
              onClick={() => void change(opened, value)}
            >
              {{ open: 'Mở lại sự cố', resolved: 'Đánh dấu đã xử lý', ignored: 'Bỏ qua sự cố' }[value]}
            </Button>
          ))}
        >
          {problem ? <Alert>{problem}</Alert> : null}
          <CaseList groupId={opened.id} />
        </Modal>
      ) : null}
    </ListPage>
  );
};
