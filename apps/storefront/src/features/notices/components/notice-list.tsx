'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';
import { Link } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { NoticeCard } from './notice-card';
import type { Notice, NoticePage } from '../utils/notice';
import { useUnreadNotices } from '../hooks/use-unread-notices';

const PER_PAGE = 30;
type InboxCategory = 'all' | 'unread' | 'services' | 'orders' | 'promos';

const markRead = ({ id }: Notice): Promise<Notice> =>
  answerOf(visitorApi().PUT('/api/v1/notifications/{noticeId}/read', { params: { path: { noticeId: id } } }));

const matchesCategory = (notice: Notice, category: InboxCategory): boolean => {
  if (category === 'all') return true;
  if (category === 'unread') return notice.readAt === null;
  const isOrderRefund = notice.kind === 'refund_update' && notice.details.purpose === 'purchase_refund';
  if (category === 'services') {
    return (
      notice.kind.startsWith('buyback_') ||
      notice.kind.startsWith('pawn_') ||
      notice.kind.startsWith('reservation_') ||
      notice.kind.startsWith('partner_') ||
      (notice.kind === 'refund_update' && !isOrderRefund)
    );
  }
  if (category === 'orders') return notice.kind.startsWith('order_') || isOrderRefund;
  return notice.kind === 'voucher_expiring' || notice.kind === 'restock';
};

export interface INoticeListProps {
  readonly embedded?: boolean;
  readonly aside?: ReactNode;
}

/** What the shop told this customer, matching today's CustomerInbox layout. */
export const NoticeList = ({ embedded = false, aside }: INoticeListProps) => {
  const Heading = embedded ? 'h2' : 'h1';
  const t = useTranslations('notices');
  const tTools = useTranslations('customerTools');
  const common = useTranslations('common');
  const { status, account } = useSession();
  const accountId = account?.id;
  const problemText = useAccountProblem();
  const { count: unreadCount, latestId, setCount } = useUnreadNotices();
  const [ownerId, setOwnerId] = useState(accountId);
  const [activeCategory, setActiveCategory] = useState<InboxCategory>('all');
  const [page, setPage] = useState(1);
  const [notices, setNotices] = useState<NoticePage>();
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const requestId = useRef(0);
  const isMounted = useRef(true);
  const currentAccountId = useRef(accountId);

  if (ownerId !== accountId) {
    setOwnerId(accountId);
    if (ownerId !== undefined) {
      setActiveCategory('all');
      setPage(1);
      setNotices(undefined);
      setProblem(undefined);
      setIsBusy(false);
    }
  }

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    currentAccountId.current = accountId;
  }, [accountId]);

  const load = useCallback(async (): Promise<void> => {
    if (accountId === undefined) return;
    const ticket = ++requestId.current;
    setProblem(undefined);
    try {
      const query = { page, perPage: PER_PAGE, ...(activeCategory === 'unread' && { isRead: 'false' as const }) };
      const found = await answerOf(visitorApi().GET('/api/v1/notifications', { params: { query } }));
      if (ticket !== requestId.current) return;
      setNotices(found);
      setCount(found.unreadCount);
    } catch (error) {
      if (ticket !== requestId.current) return;
      setProblem(problemText(error));
    }
  }, [accountId, page, activeCategory, problemText, setCount]);

  // Again whenever a notice arrives while the page is open.
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load, latestId]);

  const filteredItems = useMemo(
    () => (notices?.items ?? []).filter((item) => matchesCategory(item, activeCategory)),
    [notices, activeCategory],
  );

  const readOne = async (notice: Notice): Promise<void> => {
    if (accountId === undefined) return;
    const actorId = accountId;
    setProblem(undefined);
    setIsBusy(true);
    try {
      const answer = await markRead(notice);
      if (!isMounted.current || currentAccountId.current !== actorId) return;
      setNotices(
        (current) =>
          current && { ...current, items: current.items.map((item) => (item.id === answer.id ? answer : item)) },
      );
      setCount(Math.max(0, unreadCount - 1));
    } catch (error) {
      if (isMounted.current && currentAccountId.current === actorId) setProblem(problemText(error));
    } finally {
      if (isMounted.current && currentAccountId.current === actorId) setIsBusy(false);
    }
  };

  const readAll = async (): Promise<void> => {
    if (accountId === undefined) return;
    const actorId = accountId;
    setProblem(undefined);
    setIsBusy(true);
    try {
      await answerOf(visitorApi().PUT('/api/v1/notifications/read'));
      if (!isMounted.current || currentAccountId.current !== actorId) return;
      if (page === 1) await load();
      else setPage(1);
    } catch (error) {
      if (isMounted.current && currentAccountId.current === actorId) setProblem(problemText(error));
    } finally {
      if (isMounted.current && currentAccountId.current === actorId) setIsBusy(false);
    }
  };

  // While the page asks who is there it already shows its frame: `proxy.ts` sends guests to the sign-in.
  if (!account && status !== 'loading') {
    return (
      <section className={embedded ? 'p-6' : 'mu-wrap mu-section'}>
        <Heading className="mu-heading">{tTools('inbox')}</Heading>
        <p className="mt-2 text-sm text-slate-500">{tTools('inboxUi.signInNote')}</p>
        <Link className="mu-button mt-6 inline-block" href="/auth/signin?redirect=%2Faccount%2Fnotifications">
          {common('signIn')}
        </Link>
      </section>
    );
  }

  const total = notices?.total ?? 0;
  const offset = (page - 1) * PER_PAGE;

  return (
    <div className={`customer-inbox-clean ${embedded ? '' : 'mu-wrap mu-section'}`}>
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-strokedark">
        <div>
          <div className="flex items-center gap-3">
            <Heading className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
              {tTools('inbox')}
            </Heading>
            {unreadCount > 0 ? (
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-meta-4 dark:text-slate-300">
                {tTools('inboxUi.unreadCount', { count: unreadCount })}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tTools('inboxNote')}</p>
        </div>

        {unreadCount > 0 ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              void readAll();
            }}
            className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 max-[640px]:min-h-11 dark:border-strokedark dark:bg-meta-4 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {tTools('inboxUi.markAllRead')}
          </button>
        ) : null}
      </div>

      <div
        role="tablist"
        aria-label={t('filterLabel')}
        className="my-4 flex flex-wrap items-center gap-1.5 max-[640px]:flex-nowrap max-[640px]:gap-2 max-[640px]:overflow-x-auto max-[640px]:[scrollbar-width:none]"
      >
        {(
          [
            ['all', tTools('inboxUi.filters.all')],
            ['unread', tTools('inboxUi.filters.unread', { count: unreadCount })],
            ['services', tTools('inboxUi.filters.services')],
            ['orders', tTools('inboxUi.filters.orders')],
            ['promos', tTools('inboxUi.filters.promos')],
          ] as const
        ).map(([key, label]) => {
          const isActive = activeCategory === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveCategory(key);
                setPage(1);
              }}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all max-[640px]:min-h-11 ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-meta-4'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        className={
          aside
            ? 'grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'
            : 'min-w-0 space-y-3'
        }
      >
        <div className="min-w-0 space-y-3">
          {problem === undefined ? null : (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 text-center dark:border-rose-900 dark:bg-rose-950/20"
            >
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{problem}</p>
              <button
                type="button"
                className="mt-2 text-xs font-bold text-slate-900 underline max-[640px]:min-h-11 max-[640px]:px-3 dark:text-white"
                onClick={() => {
                  void load();
                }}
              >
                {common('retry')}
              </button>
            </div>
          )}

          {!notices && problem === undefined ? (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 text-center dark:border-strokedark dark:bg-boxdark">
              <p className="text-xs text-slate-400" role="status">
                {common('loading')}
              </p>
            </div>
          ) : null}

          {notices && filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white py-10 text-center dark:border-strokedark dark:bg-boxdark">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {activeCategory === 'unread' ? tTools('inboxUi.noUnread') : tTools('noNotifications')}
              </p>
              {activeCategory !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    setPage(1);
                  }}
                  className="mt-2 text-xs font-bold text-slate-800 underline dark:text-slate-200"
                >
                  {tTools('inboxUi.showAll')}
                </button>
              ) : null}
            </div>
          ) : null}

          {filteredItems.map((notice) => (
            <NoticeCard
              key={notice.id}
              notice={notice}
              headingLevel={embedded ? 3 : 2}
              isBusy={isBusy}
              onRead={() => {
                void readOne(notice);
              }}
            />
          ))}

          {total > PER_PAGE ? (
            <div className="mt-3 flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                {offset + 1} - {Math.min(offset + PER_PAGE, total)} / {total}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 max-[640px]:min-h-11 max-[640px]:px-4 dark:border-strokedark dark:text-slate-300"
                  disabled={isBusy || page <= 1}
                  onClick={() => {
                    setPage((current) => Math.max(1, current - 1));
                  }}
                >
                  {common('previous')}
                </button>
                <button
                  type="button"
                  className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40 max-[640px]:min-h-11 max-[640px]:px-4 dark:border-strokedark dark:text-slate-300"
                  disabled={isBusy || offset + PER_PAGE >= total}
                  onClick={() => {
                    setPage((current) => current + 1);
                  }}
                >
                  {common('next')}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {aside ? <div className="min-w-0 space-y-6">{aside}</div> : null}
      </div>
    </div>
  );
};
