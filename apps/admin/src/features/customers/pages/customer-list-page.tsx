import {
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  formatDate,
  type IconName,
  type IDataTableColumn,
  ListPage,
  Select,
  StatCard,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useMemo, useRef, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import type { IAdminSession } from '../../session/utils/session';
import { type AccountRow, customerName, customerPath, ROLE_LABELS, ROLES } from '../utils/customer';

const PER_PAGE = 20;
const ALL = 'all';
const STATUSES = [
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'blocked', label: 'Đã khóa' },
] as const;
const SORTS = ['id', 'lastName', 'createdAt'] as const;
const SEGMENTS = [
  { value: undefined, stat: 'total', label: 'Khách có tài khoản', iconName: 'users' },
  { value: 'new', stat: 'new30Days', label: 'Khách mới · 30 ngày', iconName: 'user' },
  { value: 'purchased', stat: 'purchased', label: 'Khách đã mua hàng', iconName: 'orders' },
  { value: 'repeat', stat: 'repeat', label: 'Khách quay lại', iconName: 'refresh' },
] as const satisfies readonly { readonly iconName: IconName; readonly [key: string]: unknown }[];

const readQuery = (search: URLSearchParams) => {
  const role = search.get('role');
  return {
    q: search.get('q')?.trim() ?? '',
    // Customers, unless somebody asks for the others.
    role: role === ALL ? undefined : (ROLES.find((known) => known === role) ?? 'USER'),
    status: STATUSES.find(({ value }) => value === search.get('status'))?.value,
    segment: SEGMENTS.find(({ value }) => value === search.get('segment'))?.value,
    sort: SORTS.find((known) => known === search.get('sort')) ?? 'id',
    direction: search.get('direction') === 'asc' ? ('asc' as const) : ('desc' as const),
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
  };
};
type CustomerQuery = ReturnType<typeof readQuery>;

const toSearch = ({ q, role, status, segment, sort, direction, page }: CustomerQuery): Record<string, string> => ({
  ...(q && { q }),
  ...(role !== 'USER' && { role: role ?? ALL }),
  ...(status && { status }),
  ...(segment && { segment }),
  ...((sort !== 'id' || direction !== 'desc') && { sort, direction }),
  ...(page > 1 && { page: String(page) }),
});

const NO_FILTERS = { q: '', role: 'USER', status: undefined, segment: undefined, page: 1 } as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readQuery(new URL(request.url).searchParams);
  const { q, role, status, segment, ...rest } = query;
  const wanted = { ...rest, perPage: PER_PAGE, ...(q && { q }), ...(role && { role }), ...(status && { status }) };
  const [accounts, stats] = await Promise.all([
    shopApi.GET('/api/v1/admin/users', { params: { query: { ...wanted, ...(segment && { segment }) } } }),
    shopApi.GET('/api/v1/admin/users/stats'),
  ]);
  return { query, accounts: bodyOf(accounts), stats: bodyOf(stats) };
};

type Change = { readonly account: AccountRow } & (
  { readonly role: AccountRow['role'] } | { readonly isActive: boolean }
);

const questionOf = (change: Change) => {
  const name = customerName(change.account);
  if ('role' in change)
    return {
      title: `Đổi vai trò của ${name} thành ${ROLE_LABELS[change.role].toLowerCase()}?`,
      description: 'Người này phải đăng nhập lại. Quyền Finance và Compliance đã cấp cũng bị gỡ.',
      confirmLabel: 'Đổi vai trò',
    };
  return change.isActive
    ? { title: `Mở khóa tài khoản ${name}?`, description: 'Người này đăng nhập lại được.', confirmLabel: 'Mở khóa' }
    : {
        title: `Khóa tài khoản ${name}?`,
        description: 'Người này bị đăng xuất ngay và không đăng nhập được nữa.',
        confirmLabel: 'Khóa tài khoản',
      };
};

const send = async (change: Change): Promise<void> => {
  const params = { path: { userId: change.account.id } };
  if ('role' in change)
    assertDone(await shopApi.PUT('/api/v1/admin/users/{userId}/role', { params, body: { role: change.role } }));
  else
    assertDone(
      await shopApi.PUT('/api/v1/admin/users/{userId}/status', { params, body: { isActive: change.isActive } }),
    );
};

export const Page = () => {
  const { query, accounts, stats } = useLoaderData<typeof loader>();
  const { id: ownId } = useOutletContext<IAdminSession>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, problem } = useWrite();
  const pageContainer = useRef<HTMLDivElement>(null);
  const [change, setChange] = useState<Change>();

  useReturnFocus(change !== undefined, pageContainer);

  const show = (next: Partial<CustomerQuery>): void => {
    setSearch(toSearch({ ...query, page: 1, ...next }), { replace: 'q' in next });
  };
  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  const confirm = async (): Promise<void> => {
    if (!change) return;
    const { isDone } = await write(async () => {
      await send(change);
      await revalidate();
    });
    setChange(undefined);
    if (isDone) notify({ tone: 'success', title: `Đã cập nhật tài khoản ${customerName(change.account)}.` });
  };

  const columns = useMemo<readonly IDataTableColumn<AccountRow>[]>(
    () => [
      {
        key: 'lastName',
        header: 'Khách hàng',
        isSortable: true,
        isEssential: true,
        className: 'min-w-40',
        render: (account) => (
          <>
            <Link to={customerPath(account.id)} className="font-medium hover:underline">
              {customerName(account)}
            </Link>
            <span className="block text-xs wrap-anywhere text-muted dark:text-bodydark">
              #{account.id} · {account.email}
            </span>
          </>
        ),
      },
      {
        key: 'contact',
        header: 'Liên hệ',
        className: 'min-w-40',
        render: ({ phone, address }) => (
          <>
            {phone ?? '—'}
            {address ? <span className="line-clamp-2 text-xs text-muted dark:text-bodydark">{address}</span> : null}
          </>
        ),
      },
      {
        key: 'completedOrders',
        header: 'Đơn đã giao',
        render: ({ completedOrders, lastDeliveredAt }) => (
          <>
            {completedOrders ?? '—'}
            {lastDeliveredAt ? (
              <span className="block text-xs text-muted dark:text-bodydark">
                Gần nhất {formatDate(lastDeliveredAt)}
              </span>
            ) : null}
          </>
        ),
      },
      {
        key: 'createdAt',
        header: 'Ngày đăng ký',
        isSortable: true,
        className: 'whitespace-nowrap',
        render: ({ createdAt }) => formatDate(createdAt),
      },
      {
        key: 'role',
        header: 'Vai trò',
        render: (account) => (
          <Select
            aria-label={`Vai trò của ${customerName(account)}`}
            className="w-40"
            value={account.role}
            disabled={account.id === ownId}
            options={ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }))}
            onValueChange={(value) => {
              const role = ROLES.find((known) => known === value);
              if (role && role !== account.role) setChange({ account, role });
            }}
          />
        ),
      },
      {
        key: 'isActive',
        header: 'Tài khoản',
        isEssential: true,
        render: (account) => (
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={account.isActive ? 'active' : 'danger'}
              label={account.isActive ? 'Đang hoạt động' : 'Đã khóa'}
            />
            {account.id === ownId ? null : (
              <Button
                size="sm"
                variant="secondary"
                aria-label={`${account.isActive ? 'Khóa' : 'Mở khóa'} ${customerName(account)}`}
                onClick={() => {
                  setChange({ account, isActive: !account.isActive });
                }}
              >
                {account.isActive ? 'Khóa' : 'Mở khóa'}
              </Button>
            )}
          </span>
        ),
      },
    ],
    [ownId],
  );

  return (
    <ListPage
      ref={pageContainer}
      title="Khách hàng"
      subtitle={`${accounts.total} tài khoản`}
      stats={
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {SEGMENTS.map(({ value, stat, label, iconName }) => {
            const isShown = query.segment === value;
            return (
              <Link
                key={stat}
                to={{ search: new URLSearchParams(toSearch({ ...query, ...NO_FILTERS, segment: value })).toString() }}
                aria-current={isShown ? 'true' : undefined}
                className="block rounded-card"
              >
                <StatCard
                  label={label}
                  value={stats[stat] ?? '—'}
                  iconName={iconName}
                  tone={isShown ? 'lead' : 'default'}
                  className="h-full"
                />
              </Link>
            );
          })}
        </div>
      }
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm tên, email, số điện thoại…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Vai trò"
            className="sm:w-44"
            value={query.role ?? ALL}
            options={[
              { value: ALL, label: 'Mọi vai trò' },
              ...ROLES.map((value) => ({ value, label: ROLE_LABELS[value] })),
            ]}
            onValueChange={(value) => {
              show({ role: ROLES.find((known) => known === value) });
            }}
          />
          <Select
            aria-label="Tài khoản"
            className="sm:w-44"
            value={query.status ?? ALL}
            options={[{ value: ALL, label: 'Mọi tài khoản' }, ...STATUSES]}
            onValueChange={(value) => {
              show({ status: STATUSES.find((known) => known.value === value)?.value });
            }}
          />
        </FilterBar>
      }
    >
      {problem ? <Alert>{problem}</Alert> : null}
      <DataTable
        columns={columns}
        data={accounts.items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có khách hàng phù hợp."
        sort={{ key: query.sort, direction: query.direction }}
        onSortChange={({ key, direction }) => {
          const sort = SORTS.find((known) => known === key);
          if (sort) show({ sort, direction });
        }}
        pagination={{
          page: accounts.page,
          total: accounts.total,
          totalPages: Math.max(1, Math.ceil(accounts.total / PER_PAGE)),
        }}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-customers"
        labels={{ tableRegion: 'Danh sách khách hàng', recordCount: (count) => `${count} tài khoản` }}
      />
      {change ? (
        <ConfirmDialog
          isOpen
          {...questionOf(change)}
          cancelLabel="Đóng"
          tone={'isActive' in change && !change.isActive ? 'danger' : 'brand'}
          onOpenChange={(isOpen) => {
            if (!isOpen) setChange(undefined);
          }}
          onConfirm={confirm}
        />
      ) : null}
    </ListPage>
  );
};
