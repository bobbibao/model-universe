import { Button, cn, Icon, IconButton, Skeleton } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useWrite } from '../../../hooks/use-write';
import { problemMessage } from '../../../lib/api/api-problem';
import { useLookedAt } from '../../alerts/hooks/use-looked-at';
import type { ShopAlert } from '../../alerts/utils/alert';
import type { IAdminSession } from '../../session/utils/session';
import {
  agoText,
  alertLookOf,
  alertPath,
  fetchOpenAlerts,
  markAlertsSeen,
  settleAlert,
} from '../../alerts/utils/open-alerts';

/** How long a settled row takes to fold away. */
const LEAVE_MS = 260;

interface IAlertPanelProps {
  readonly session: IAdminSession;
  readonly openCount: number;
  readonly unseenCount: number;
  readonly newestId: number;
  readonly onClose: () => void;
}

const WaitingRows = () => (
  <div aria-hidden="true" className="space-y-5 px-5 py-4">
    {[0, 1, 2].map((row) => (
      <div key={row} className="flex gap-3">
        <Skeleton tone="mist" shape="circle" className="size-10 shrink-0" />
        <div className="flex-1 space-y-2 pt-1">
          <Skeleton tone="mist" shape="pill" className="h-3.5 w-4/5" />
          <Skeleton tone="mist" shape="pill" className="h-3 w-3/5" />
        </div>
      </div>
    ))}
  </div>
);

interface IAlertRowProps {
  readonly alert: ShopAlert;
  /** The page where it is handled. */
  readonly path: string;
  readonly index: number;
  readonly isNew: boolean;
  readonly isLeaving: boolean;
  readonly isBusy: boolean;
  readonly onOpen: () => void;
  readonly onSettle: () => void;
}

const AlertRow = ({ alert, path, index, isNew, isLeaving, isBusy, onOpen, onSettle }: IAlertRowProps) => {
  const { iconName, className } = alertLookOf(alert.kind);
  return (
    <li
      style={{ animationDelay: `${80 + index * 45}ms` }}
      className={cn(
        'group/alert relative grid animate-arrive-row grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-250 ease-mu',
        isLeaving && 'grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="flex items-start gap-1 overflow-hidden rounded-control pr-1 transition-colors hover:bg-mist-fill/70">
        <Link
          to={path}
          onClick={onOpen}
          className="flex min-w-0 flex-1 gap-3 rounded-control px-3 py-3 focus-visible:-outline-offset-2"
        >
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', className)}>
            <Icon name={iconName} size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start gap-2 text-sm leading-snug font-semibold text-mist-ink">
              <span className="min-w-0 break-words">{alert.title}</span>
              {isNew ? (
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-danger">
                  <span className="sr-only">Mới</span>
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 line-clamp-2 text-sm text-mist-muted">{alert.content}</span>
            <span className="mt-1 block text-xs text-mist-muted tabular-nums">{agoText(alert.createdAt)}</span>
          </span>
        </Link>
        <IconButton
          aria-label={`Đánh dấu đã xử lý: ${alert.title}`}
          title="Đánh dấu đã xử lý"
          shape="circle"
          className="mt-2 text-mist-muted hover:bg-mist-good hover:text-mist-good-ink dark:text-mist-muted dark:hover:bg-mist-good"
          isLoading={isLeaving}
          disabled={isBusy}
          onClick={onSettle}
        >
          <Icon name="check" size={18} />
        </IconButton>
      </div>
    </li>
  );
};

/**
 * The newest open alerts behind the bell: what happened, when, and the way to it. Those it shows count as looked at;
 * they keep their dot until the panel is closed.
 */
export const AlertPanel = ({ session, openCount, unseenCount, newestId, onClose }: IAlertPanelProps) => {
  const [alerts, setAlerts] = useState<readonly ShopAlert[]>();
  const [fetched, setFetched] = useState<readonly ShopAlert[]>();
  const [newIds, setNewIds] = useState<ReadonlySet<number>>(new Set());
  const [loadProblem, setLoadProblem] = useState<string>();
  const [tryCount, setTryCount] = useState(0);
  const [leavingId, setLeavingId] = useState<number>();
  const { write, headersFor, isBusy, problem } = useWrite();

  useLookedAt(fetched);

  // Again with every new alert, and whenever the count of the shop moves: somebody else may have settled one.
  useEffect(() => {
    let isGone = false;
    fetchOpenAlerts()
      .then(({ items }) => {
        if (isGone) return;
        setAlerts(items);
        setFetched(items);
        // The mark comes back from the server as seen, so the dots are kept here.
        setNewIds((current) => new Set([...current, ...items.filter(({ isSeen }) => !isSeen).map(({ id }) => id)]));
        setLoadProblem(undefined);
      })
      .catch((error: unknown) => {
        if (!isGone) setLoadProblem(problemMessage(error));
      });
    return () => {
      isGone = true;
    };
  }, [openCount, newestId, tryCount]);

  const settle = async (id: number): Promise<void> => {
    setLeavingId(id);
    const { isDone } = await write(() => settleAlert(id, headersFor(['resolve', id])));
    if (!isDone) {
      setLeavingId(undefined);
      return;
    }
    setTimeout(() => {
      setAlerts((current) => current?.filter((alert) => alert.id !== id));
      setLeavingId(undefined);
    }, LEAVE_MS);
  };

  const message = problem ?? loadProblem;
  return (
    <div className="flex max-h-[min(36rem,calc(100dvh-6rem))] flex-col">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
        <h2 className="text-base font-semibold text-mist-ink">Thông báo</h2>
        {alerts && unseenCount > 0 ? (
          <button
            type="button"
            className="min-h-11 cursor-pointer rounded-full px-2 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-mist-ink"
            onClick={() => {
              markAlertsSeen({ upToId: newestId }).catch((error: unknown) => {
                setLoadProblem(problemMessage(error));
              });
            }}
          >
            Đánh dấu đã xem tất cả
          </button>
        ) : null}
      </div>
      {message ? (
        <div role="alert" className="mx-5 mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-danger">
          {message}
          {loadProblem ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTryCount((count) => count + 1);
              }}
            >
              Thử lại
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto px-2">
        {alerts === undefined && !loadProblem ? <WaitingRows /> : null}
        {alerts?.length === 0 ? (
          <div className="flex animate-appear flex-col items-center gap-3 px-6 py-10 text-center text-sm text-mist-muted">
            <span className="flex size-12 items-center justify-center rounded-full bg-mist-good text-mist-good-ink">
              <Icon name="check" size={22} />
            </span>
            Không còn cảnh báo nào chờ xử lý.
          </div>
        ) : null}
        <ul aria-label="Cảnh báo chưa xử lý">
          {(alerts ?? []).map((alert, index) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              path={alertPath(alert, session)}
              index={index}
              isNew={newIds.has(alert.id)}
              isLeaving={alert.id === leavingId}
              isBusy={isBusy}
              onOpen={onClose}
              onSettle={() => void settle(alert.id)}
            />
          ))}
        </ul>
      </div>
      <div className="border-t border-mist-line p-3">
        <Button asChild size="sm" variant="mist" isFullWidth>
          <Link to="/alerts" onClick={onClose}>
            {openCount > 0 ? `Xem tất cả ${openCount} việc chờ xử lý` : 'Xem tất cả cảnh báo'}
          </Link>
        </Button>
      </div>
    </div>
  );
};
