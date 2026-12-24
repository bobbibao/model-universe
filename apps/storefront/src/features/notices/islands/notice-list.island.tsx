'use client';

import { Badge, Button, cn, EmptyState, Pagination, Skeleton, Tabs } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice as Alert } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type Notice, type NoticePage, pathOf, topicOf } from '../notice';
import { useNoticeFacts } from '../use-notice-facts';
import { useUnreadNotices } from './unread-notices.island';

const PER_PAGE = 20;
const FILTERS = ['all', 'unread'] as const;

const markRead = ({ id }: Notice): Promise<Notice> =>
  answerOf(visitorApi().PUT('/api/v1/notifications/{noticeId}/read', { params: { path: { noticeId: id } } }));

interface INoticeCardProps {
  readonly notice: Notice;
  readonly onRead: () => void;
}

const NoticeCard = ({ notice, onRead }: INoticeCardProps) => {
  const t = useTranslations('notices');
  const { time } = useShopFormat();
  const factsOf = useNoticeFacts();
  const { kind, readAt, createdAt } = notice;
  const isUnread = readAt === null;
  const path = pathOf(notice);
  const title = t.has(`kinds.${kind}`) ? t(`kinds.${kind}`) : t('kinds.other');

  return (
    <li
      className={cn(
        'rounded-panel border bg-surface p-4 shadow-mu-sm sm:p-5',
        isUnread ? 'border-brand/50' : 'border-ivory-line',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Badge tone="neutral" appearance="soft" size="sm">
          {t(`topics.${topicOf(notice)}`)}
        </Badge>
        <span className="text-muted">{time(createdAt)}</span>
      </div>
      <h3 className={cn('mt-2 wrap-anywhere text-navy-950', isUnread ? 'font-semibold' : 'font-medium')}>
        {title}
        {isUnread ? <span className="ml-2 text-sm font-medium text-brand">{t('unread')}</span> : null}
      </h3>
      <ul className="mt-1 space-y-0.5 text-sm leading-6 text-ink-muted">
        {factsOf(notice).map((fact) => (
          <li key={fact} className="wrap-anywhere whitespace-pre-line">
            {fact}
          </li>
        ))}
      </ul>
      {path !== null || isUnread ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-ivory-line pt-3">
          {path === null ? null : (
            <Button asChild variant="secondary">
              {/* Who opens what a notice is about has read it. */}
              <Link href={path} onClick={isUnread ? onRead : undefined}>
                {t('open')}
              </Link>
            </Button>
          )}
          {isUnread ? (
            <Button type="button" variant="ghost" onClick={onRead}>
              {t('markRead')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
};

/** What the shop told this customer, the latest first. */
export const NoticeListIsland = () => {
  const t = useTranslations('notices');
  const problemText = useAccountProblem();
  const { count: unreadCount, latestId, setCount } = useUnreadNotices();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [page, setPage] = useState(1);
  const [notices, setNotices] = useState<NoticePage>();
  const [problem, setProblem] = useState<string>();
  const [isMarking, setIsMarking] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      const query = { page, perPage: PER_PAGE, ...(filter === 'unread' && { isRead: 'false' as const }) };
      const found = await answerOf(visitorApi().GET('/api/v1/notifications', { params: { query } }));
      setNotices(found);
      setCount(found.unreadCount);
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [page, filter, problemText, setCount]);

  // Again whenever a notice arrives while the page is open.
  useEffect(() => {
    void load();
  }, [load, latestId]);

  const readOne = async (notice: Notice): Promise<void> => {
    setProblem(undefined);
    try {
      const answer = await markRead(notice);
      setNotices(
        (current) =>
          current && { ...current, items: current.items.map((item) => (item.id === answer.id ? answer : item)) },
      );
      setCount(Math.max(0, unreadCount - 1));
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  const readAll = async (): Promise<void> => {
    setProblem(undefined);
    setIsMarking(true);
    try {
      await answerOf(visitorApi().PUT('/api/v1/notifications/read'));
      if (page === 1) await load();
      else setPage(1);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsMarking(false);
    }
  };

  const list = (
    <>
      {problem === undefined ? null : (
        <Alert tone="danger">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {t('retry')}
          </button>
        </Alert>
      )}
      {!notices && problem === undefined ? (
        <div role="status" className="space-y-4">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-32 rounded-panel" />
          <Skeleton className="h-32 rounded-panel" />
        </div>
      ) : null}
      {notices?.total === 0 ? (
        <EmptyState
          iconName="mail"
          title={t(filter === 'unread' ? 'allRead' : 'empty')}
          description={filter === 'unread' ? undefined : t('emptyHint')}
        />
      ) : null}
      {notices && notices.items.length > 0 ? (
        <ul className="space-y-4">
          {notices.items.map((notice) => (
            <NoticeCard key={notice.id} notice={notice} onRead={() => void readOne(notice)} />
          ))}
        </ul>
      ) : null}
      {notices && notices.total > PER_PAGE ? (
        <Pagination
          page={page}
          totalPages={Math.ceil(notices.total / PER_PAGE)}
          onPageChange={setPage}
          labels={{
            navigationLabel: t('pages'),
            previousLabel: t('previousPage'),
            nextLabel: t('nextPage'),
            pageLabel: (number) => t('page', { page: number }),
          }}
        />
      ) : null}
    </>
  );

  return (
    <section aria-labelledby="notices-title" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="notices-title" className="text-title-sm font-semibold text-navy-950">
          {t('title')}
        </h2>
        {unreadCount > 0 ? (
          <Button type="button" variant="secondary" isLoading={isMarking} onClick={() => void readAll()}>
            {t('markAllRead')}
          </Button>
        ) : null}
      </div>
      <Tabs
        listLabel={t('filterLabel')}
        value={filter}
        onValueChange={(value) => {
          setFilter(FILTERS.find((known) => known === value) ?? 'all');
          setPage(1);
        }}
        items={FILTERS.map((value) => ({
          value,
          label: t(`filters.${value}`),
          badge: value === 'unread' && unreadCount > 0 ? unreadCount : undefined,
          content: list,
        }))}
        panelClassName="mt-5 space-y-5"
      />
    </section>
  );
};
