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
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import { CONTACT_LABELS, CONTACT_LOOKS, CONTACT_STATUSES, type ContactMessage } from '../utils/contact';

const ALL = 'all';

const ContactBadge = ({ status }: Pick<ContactMessage, 'status'>) => (
  <StatusBadge status={CONTACT_LOOKS[status]} label={CONTACT_LABELS[status]} />
);

/** What people wrote in the contact form of the shop. */
export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [opened, setOpened] = useState<ContactMessage>();

  const q = search.get('q')?.trim() ?? '';
  const status = CONTACT_STATUSES.find((known) => known === search.get('status'));
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);

  const show = (
    next: { readonly q?: string; readonly status?: string | undefined; readonly page?: number },
    replace = false,
  ): void => {
    const wanted = { q, status, ...next };
    setSearch(
      {
        ...(wanted.q && { q: wanted.q }),
        ...(wanted.status && { status: wanted.status }),
        ...(wanted.page && wanted.page > 1 && { page: String(wanted.page) }),
      },
      { replace: replace || 'q' in next },
    );
  };
  const [text, setText] = useSearchText(q, (wanted) => {
    show({ q: wanted });
  });

  const {
    data,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page,
    queryKey: JSON.stringify({ q, status }),
    onPageChange: (nextPage) => {
      show({ page: nextPage }, true);
    },
    load: async (requestedPage, perPage) => {
      const query = { page: requestedPage, perPage, ...(q && { q }), ...(status && { status }) };
      const isAllWaiting = status === 'NEW' && !q;
      const [messages, waiting] = await Promise.all([
        shopApi.GET('/api/v1/admin/contacts', { params: { query } }),
        isAllWaiting
          ? null
          : shopApi.GET('/api/v1/admin/contacts', { params: { query: { status: 'NEW', perPage: 1 } } }),
      ]);
      const list = bodyOf(messages);
      return { messages: list, waitingCount: waiting ? bodyOf(waiting).total : list.total };
    },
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
        <div className="relative flex flex-col justify-center max-sm:min-h-11">
          <button
            type="button"
            className="rounded-sm text-left font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            onClick={() => {
              open(message);
            }}
          >
            <span className="line-clamp-1">{message.name}</span>
          </button>
          <span className="line-clamp-1 text-xs break-all text-muted dark:text-bodydark">{message.email}</span>
        </div>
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
      await reload();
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
      ref={pageContainer}
      isFitted
      title="Tin nhắn liên hệ"
      subtitle={data ? `${data.waitingCount} tin mới` : undefined}
      banner={
        loadProblem ? (
          <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
            {loadProblem}
          </LoadProblem>
        ) : undefined
      }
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
        data={data?.messages.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText="Không có tin nhắn phù hợp. Tin nhắn khách gửi từ trang liên hệ của cửa hàng sẽ hiện tại đây."
        pagination={data ? paginationOf(data.messages) : undefined}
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
          if (!isOpen && !isBusy) open(undefined);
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
              <a
                href={`mailto:${opened.email}`}
                className="inline-flex items-center wrap-anywhere underline max-sm:min-h-11"
              >
                {opened.email}
              </a>
              {opened.phone ? (
                <a href={`tel:${opened.phone}`} className="inline-flex items-center underline max-sm:min-h-11">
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
