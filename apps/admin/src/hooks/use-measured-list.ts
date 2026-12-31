import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { ApiProblem, problemMessage } from '../lib/api/api-problem';
import { MAX_ROWS } from '../lib/utils/list-size';
import { useTablePageSize } from './use-table-page-size';

interface IUseMeasuredListOptions<TData> {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly page: number;
  readonly onPageChange: (page: number) => void;
  /** Stable key representing filters and sort (without page), so changes trigger a reload. */
  readonly queryKey: string;
  /** Maximum `perPage` accepted by the endpoint (defaults to 100). */
  readonly maxRows?: number | undefined;
  /** This many rows whatever fits. */
  readonly fixedRows?: number | undefined;
  /** Re-measure when surrounding layout changes (e.g. active tab). */
  readonly layoutKey?: string | number | boolean | undefined;
  readonly load: (page: number, perPage: number) => Promise<TData>;
}

interface IMeasuredListState<TData> {
  readonly data: TData | undefined;
  readonly pageSize: number;
  readonly isLoading: boolean;
  readonly problem: string | undefined;
  readonly reload: () => Promise<void>;
}

const isAuthRefusal = (error: unknown): boolean =>
  error instanceof ApiProblem && (error.status === 401 || error.status === 403);

/**
 * Fetches a server-paginated list only after its table height has been measured, keeps the first visible record
 * when the window resizes, and avoids double-fetching while the page number adjusts.
 * First-load failures and any 401/403 refusal are thrown during render so the route error boundary handles them;
 * later server/network errors keep the last loaded rows and surface an alert message.
 */
export const useMeasuredList = <TData>({
  containerRef,
  page,
  onPageChange,
  queryKey,
  maxRows = MAX_ROWS,
  fixedRows,
  layoutKey,
  load,
}: IUseMeasuredListOptions<TData>): IMeasuredListState<TData> => {
  const pendingPageRef = useRef<{ readonly page: number; readonly size: number } | undefined>(undefined);
  const waitersRef = useRef<(() => void)[]>([]);
  const hasLoadedRef = useRef(false);
  const [data, setData] = useState<TData>();
  const [isLoading, setIsLoading] = useState(true);
  const [problem, setProblem] = useState<string>();
  const [fatalError, setFatalError] = useState<Error>();
  const [reloadCount, setReloadCount] = useState(0);

  const pageSize = useTablePageSize(containerRef, {
    page,
    maxRows,
    fixedRows,
    layoutKey,
    onPageSizeChange: (nextPage, nextSize) => {
      pendingPageRef.current = { page: nextPage, size: nextSize };
      onPageChange(nextPage);
    },
  });

  const runLoad = useEffectEvent((requestedPage: number, perPage: number) => load(requestedPage, perPage));

  useEffect(() => {
    if (pageSize < 1) return;
    const pending = pendingPageRef.current;
    if (pending !== undefined) {
      if (pending.size === pageSize && pending.page !== page) return;
      pendingPageRef.current = undefined;
    }

    let isCancelled = false;
    setIsLoading(true);
    setProblem(undefined);

    void runLoad(page, pageSize)
      .then((result) => {
        if (isCancelled) return;
        hasLoadedRef.current = true;
        setData(result);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (isCancelled) return;
        setIsLoading(false);
        if (!hasLoadedRef.current || isAuthRefusal(error)) {
          setFatalError(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        setProblem(problemMessage(error));
      })
      .finally(() => {
        if (isCancelled) return;
        const waiters = waitersRef.current.splice(0);
        for (const done of waiters) done();
      });

    return () => {
      isCancelled = true;
    };
  }, [page, pageSize, queryKey, reloadCount]);

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waitersRef.current.push(resolve);
        setReloadCount((count) => count + 1);
      }),
    [],
  );

  if (fatalError !== undefined) throw fatalError;

  return { data, pageSize, isLoading, problem, reload };
};
