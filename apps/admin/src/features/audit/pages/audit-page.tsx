import type { operations } from '@mu/api-client';
import { Badge, Button, DataTable, formatDateTime, type IDataTableColumn, ListPage } from '@mu/ui';
import { type SubmitEvent, useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { DateField, SelectField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';

type Events = operations['AdminAuditEventsController_list_v1']['responses'][200]['content']['application/json'];
type AuditEvent = Events['items'][number];
type Check = operations['AdminAuditEventsController_check_v1']['responses'][200]['content']['application/json'];

const PER_PAGE = 50;
const MAX_TEXT_LENGTH = 100;

const OUTCOMES = [
  { value: 'success', label: 'Thành công', tone: 'success' },
  { value: 'denied', label: 'Bị từ chối', tone: 'warning' },
  { value: 'failure', label: 'Lỗi', tone: 'danger' },
] as const;

const ACTORS: Readonly<Record<AuditEvent['actorType'], string>> = {
  user: 'Người dùng',
  guest: 'Khách chưa đăng nhập',
  agent: 'Agent',
  webhook: 'Đối tác gọi về',
  job: 'Hệ thống tự chạy',
};

const FILTERS = ['action', 'entityType', 'entityId', 'actorUserId', 'outcome', 'from', 'to'] as const;
type Filters = Readonly<Record<(typeof FILTERS)[number], string>>;

const filtersOf = (search: URLSearchParams): Filters =>
  Object.fromEntries(FILTERS.map((name) => [name, search.get(name)?.trim() ?? ''])) as Filters;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const filters = filtersOf(search);
  const outcome = OUTCOMES.find(({ value }) => value === filters.outcome)?.value;
  const actorUserId = /^[1-9]\d{0,8}$/.test(filters.actorUserId) ? Number(filters.actorUserId) : undefined;
  const { action, entityType, entityId, from, to } = filters;
  const query = {
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    perPage: PER_PAGE,
    ...(action && { action }),
    ...(entityType && { entityType }),
    ...(entityId && { entityId }),
    ...(actorUserId && { actorUserId }),
    ...(outcome && { outcome }),
    ...(from && { from }),
    ...(to && { to }),
  };
  return { filters, events: bodyOf(await shopApi.GET('/api/v1/admin/audit/events', { params: { query } })) };
};

const COLUMNS: readonly IDataTableColumn<AuditEvent>[] = [
  {
    key: 'occurredAt',
    header: 'Thời điểm',
    className: 'whitespace-nowrap',
    render: ({ occurredAt }) => formatDateTime(occurredAt),
  },
  {
    key: 'actor',
    header: 'Ai làm',
    className: 'min-w-40',
    render: ({ actorName, actorType, actorUserId }) => (
      <>
        {actorName ?? ACTORS[actorType]}
        {actorUserId === null ? null : (
          <span className="block text-xs text-muted dark:text-bodydark">
            {ACTORS[actorType]} #{actorUserId}
          </span>
        )}
      </>
    ),
  },
  {
    key: 'action',
    header: 'Thao tác',
    isEssential: true,
    className: 'min-w-64',
    render: ({ action, entityType, entityId, reason, details }) => (
      <>
        <span className="font-medium break-words">{action}</span>
        {entityType ? (
          <span className="block text-xs text-muted dark:text-bodydark">
            {entityType} {entityId ? `#${entityId}` : null}
          </span>
        ) : null}
        {reason ? <span className="block text-xs break-words">{reason}</span> : null}
        {details && Object.keys(details).length > 0 ? (
          <details className="mt-1 text-xs">
            <summary className="cursor-pointer">Chi tiết</summary>
            <pre className="mt-1 max-w-lg break-words whitespace-pre-wrap">{JSON.stringify(details, null, 2)}</pre>
          </details>
        ) : null}
      </>
    ),
  },
  {
    key: 'outcome',
    header: 'Kết quả',
    render: ({ outcome }) => {
      const known = OUTCOMES.find(({ value }) => value === outcome);
      return <Badge tone={known?.tone ?? 'neutral'}>{known?.label ?? outcome}</Badge>;
    },
  },
];

const brokenText = (what: string, { id, occurredAt }: NonNullable<Check['events']>): string =>
  `${what} bị sửa hoặc xóa từ dòng #${id} (${formatDateTime(occurredAt)}).`;

const FilterForm = ({ filters }: { readonly filters: Filters }) => {
  const [form, setForm] = useState(filters);
  const [, setSearch] = useSearchParams();
  const isOutOfOrder = Boolean(form.from && form.to && form.to < form.from);
  const change = (next: Partial<Filters>): void => {
    setForm((current) => ({ ...current, ...next }));
  };
  const apply = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!isOutOfOrder) setSearch(Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim())));
  };
  return (
    <form aria-label="Lọc nhật ký" className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={apply}>
      <TextField
        label="Thao tác"
        placeholder="Ví dụ: refunds. hoặc price"
        maxLength={MAX_TEXT_LENGTH}
        value={form.action}
        onValueChange={(action) => {
          change({ action });
        }}
      />
      <TextField
        label="Loại đối tượng"
        placeholder="Ví dụ: order"
        maxLength={MAX_TEXT_LENGTH}
        value={form.entityType}
        onValueChange={(entityType) => {
          change({ entityType });
        }}
      />
      <TextField
        label="Mã đối tượng"
        maxLength={MAX_TEXT_LENGTH}
        value={form.entityId}
        onValueChange={(entityId) => {
          change({ entityId });
        }}
      />
      <TextField
        label="Mã người làm"
        inputMode="numeric"
        maxLength={9}
        value={form.actorUserId}
        onValueChange={(typed) => {
          change({ actorUserId: typed.replaceAll(/\D/g, '') });
        }}
      />
      <SelectField
        label="Kết quả"
        emptyLabel="Tất cả"
        options={OUTCOMES}
        value={OUTCOMES.find(({ value }) => value === form.outcome)?.value ?? ''}
        onValueChange={(outcome) => {
          change({ outcome });
        }}
      />
      <DateField
        label="Từ ngày"
        value={form.from}
        onValueChange={(from) => {
          change({ from });
        }}
      />
      <DateField
        label="Đến ngày"
        value={form.to}
        error={isOutOfOrder ? 'Ngày cuối phải sau ngày đầu.' : undefined}
        onValueChange={(to) => {
          change({ to });
        }}
      />
      <div className="flex gap-3 self-end">
        <Button type="submit">Lọc</Button>
        <Button
          variant="ghost"
          onClick={() => {
            setSearch({});
          }}
        >
          Bỏ lọc
        </Button>
      </div>
    </form>
  );
};

/** Who did what in the shop, and proof that nobody rewrote it. */
export const Page = () => {
  const { filters, events } = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const { write, isBusy, problem } = useWrite();
  const [checked, setChecked] = useState<Check>();
  const check = (): Promise<unknown> =>
    write(async () => {
      setChecked(undefined);
      setChecked(bodyOf(await shopApi.GET('/api/v1/admin/audit/check')));
    });
  const broken = checked
    ? [
        checked.events && brokenText('Nhật ký thao tác', checked.events),
        checked.incidents && brokenText('Nhật ký sự cố', checked.incidents),
      ].filter((line) => line !== null)
    : [];

  return (
    <ListPage
      title="Nhật ký thao tác"
      subtitle="Mọi thay đổi quan trọng: ai làm, lúc nào, kết quả ra sao."
      contentClassName="flex flex-col gap-6"
      actions={
        <Button variant="secondary" isLoading={isBusy} onClick={() => void check()}>
          Kiểm tra nhật ký có bị sửa
        </Button>
      }
      banner={
        problem || checked ? (
          <>
            {problem ? <Alert>{problem}</Alert> : null}
            {broken.map((line) => (
              <Alert key={line}>{line}</Alert>
            ))}
            {checked && broken.length === 0 ? <p role="status">Nhật ký nguyên vẹn, không dòng nào bị sửa.</p> : null}
          </>
        ) : undefined
      }
    >
      <FilterForm key={JSON.stringify(filters)} filters={filters} />
      <DataTable
        columns={COLUMNS}
        data={events.items}
        rowKey={({ id }) => id}
        isLoading={useNavigation().state === 'loading'}
        emptyText="Không có dòng nào khớp."
        pagination={{
          page: events.page,
          total: events.total,
          totalPages: Math.max(1, Math.ceil(events.total / PER_PAGE)),
        }}
        onPageChange={(page) => {
          setSearch({ ...Object.fromEntries(search), page: String(page) });
        }}
        labels={{ tableRegion: 'Nhật ký thao tác', recordCount: (count) => `${count} dòng` }}
      />
    </ListPage>
  );
};
