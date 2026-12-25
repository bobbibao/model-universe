import {
  Button,
  DataTable,
  FilterBar,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Modal,
  Select,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useRevalidator, useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf, rowsInWindow } from '../../../lib/utils/list-size';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import { CONTACT_LABELS, CONTACT_LOOKS, CONTACT_STATUSES, type ContactMessage } from '../utils/contact';

const ALL = 'all';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const q = search.get('q')?.trim() ?? '';
  const status = CONTACT_STATUSES.find((known) => known === search.get('status'));
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: rowsInWindow(), ...(q && { q }), ...(status && { status }) };
  const isAllWaiting = status === 'NEW' && !q;
  const [messages, waiting] = await Promise.all([
    shopApi.GET('/api/v1/admin/contacts', { params: { query } }),
    isAllWaiting ? null : shopApi.GET('/api/v1/admin/contacts', { params: { query: { status: 'NEW', perPage: 1 } } }),
  ]);
  const list = bodyOf(messages);
  return { q, status, messages: list, waitingCount: waiting ? bodyOf(waiting).total : list.total };
};

const ContactBadge = ({ status }: Pick<ContactMessage, 'status'>) => (
  <StatusBadge status={CONTACT_LOOKS[status]} label={CONTACT_LABELS[status]} />
);

/** What people wrote in the contact form of the shop. */
export const Page = () => {
  const { q, status, messages, waitingCount } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const [opened, setOpened] = useState<ContactMessage>();

  const show = (next: { readonly q?: string; readonly status?: string | undefined; readonly page?: number }): void => {
    const wanted = { q, status, ...next };
    setSearch(
      {
        ...(wanted.q && { q: wanted.q }),
        ...(wanted.status && { status: wanted.status }),
        ...(wanted.page && { page: String(wanted.page) }),
      },
      { replace: 'q' in next },
    );
  };
  const [text, setText] = useSearchText(q, (wanted) => {
    show({ q: wanted });
  });
  const open = (message: ContactMessage | undefined): void => {
    clearProblem();
    setOpened(message);
  };

  const columns: readonly IDataTableColumn<ContactMessage>[] = [
    {
      key: 'name',
      header: 'Người gửi',
      isEssential: true,
      className: 'min-w-40',
      render: (message) => (
        <>
          <button
            type="button"
            className="line-clamp-1 text-left font-medium hover:underline"
            onClick={() => {
              open(message);
            }}
          >
            {message.name}
          </button>
          <span className="line-clamp-1 text-xs break-all text-muted dark:text-bodydark">{message.email}</span>
        </>
      ),
    },
    {
      key: 'message',
      header: 'Nội dung',
      isEssential: true,
      className: 'min-w-60',
      render: ({ message }) => <span className="line-clamp-2 wrap-anywhere">{message}</span>,
    },
    { key: 'status', header: 'Trạng thái', render: ContactBadge },
    {
      key: 'createdAt',
      header: 'Ngày gửi',
      className: 'whitespace-nowrap',
      render: ({ createdAt }) => formatDateTime(createdAt),
    },
  ];

  const toggle = async ({ id, status: current }: ContactMessage): Promise<void> => {
    const { isDone } = await write(async () => {
      assertDone(
        await shopApi.PUT('/api/v1/admin/contacts/{messageId}/status', {
          params: { path: { messageId: id } },
          body: { status: current === 'NEW' ? 'HANDLED' : 'NEW' },
        }),
      );
      await revalidate();
    });
    if (!isDone) return;
    notify({
      tone: 'success',
      title: current === 'NEW' ? 'Đã đánh dấu là đã xử lý.' : 'Đã chuyển lại thành chưa xử lý.',
    });
    open(undefined);
  };

  return (
    <ListPage
      isFitted
      title="Tin nhắn liên hệ"
      subtitle={`${waitingCount} tin mới`}
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm tên, email, nội dung…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Trạng thái"
            className="sm:w-44"
            value={status ?? ALL}
            options={[
              { value: ALL, label: 'Mọi trạng thái' },
              ...CONTACT_STATUSES.map((value) => ({ value, label: CONTACT_LABELS[value] })),
            ]}
            onValueChange={(value) => {
              show({ status: value === ALL ? undefined : value });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={columns}
        data={messages.items}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có tin nhắn phù hợp."
        pagination={paginationOf(messages)}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-contacts"
        labels={{ tableRegion: 'Danh sách tin nhắn liên hệ', recordCount: (count) => `${count} tin nhắn` }}
      />
      <Modal
        isOpen={opened !== undefined}
        title={opened ? `Tin nhắn từ ${opened.name}` : ''}
        onOpenChange={(isOpen) => {
          if (!isOpen) open(undefined);
        }}
        footer={
          opened ? (
            <Button isLoading={isBusy} onClick={() => void toggle(opened)}>
              {opened.status === 'NEW' ? 'Đánh dấu đã xử lý' : 'Đánh dấu chưa xử lý'}
            </Button>
          ) : null
        }
      >
        {opened ? (
          <div className="flex flex-col gap-4 text-sm">
            {problem ? <Alert>{problem}</Alert> : null}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a href={`mailto:${opened.email}`} className="wrap-anywhere underline">
                {opened.email}
              </a>
              {opened.phone ? (
                <a href={`tel:${opened.phone}`} className="underline">
                  {opened.phone}
                </a>
              ) : null}
              {opened.company ? <span>{opened.company}</span> : null}
              <ContactBadge status={opened.status} />
            </p>
            <p className="wrap-anywhere whitespace-pre-wrap">{opened.message}</p>
            <p className="text-xs text-muted dark:text-bodydark">Gửi lúc {formatDateTime(opened.createdAt)}</p>
          </div>
        ) : null}
      </Modal>
    </ListPage>
  );
};
