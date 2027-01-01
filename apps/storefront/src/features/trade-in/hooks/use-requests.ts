import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { ApiProblem } from '@/lib/api/visitor-api';

interface IKnownRequest {
  readonly id: number;
}

export interface IRequestCalls<TSummary extends IKnownRequest, TRequest extends IKnownRequest> {
  readonly list: () => Promise<readonly TSummary[]>;
  readonly read: (id: number) => Promise<TRequest>;
}

/**
 * The requests of one service and the one that is open. `calls` keeps its identity between renders; `linkedId` opens
 * the request a notice of the shop links to.
 */
export const useRequests = <TSummary extends IKnownRequest, TRequest extends IKnownRequest>(
  { list, read }: IRequestCalls<TSummary, TRequest>,
  linkedId: number | null,
) => {
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [rows, setRows] = useState<readonly TSummary[]>([]);
  const [selected, setSelected] = useState<TRequest | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const loadId = useRef(0);
  const openId = useRef(0);
  const isMounted = useRef(true);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++loadId.current;
    try {
      const next = await list();
      if (ticket !== loadId.current) return;
      setRows(next);
      setError(undefined);
    } catch (caught) {
      if (ticket !== loadId.current) return;
      setError(problemText(caught));
    } finally {
      if (ticket === loadId.current) setIsLoading(false);
    }
  }, [list, problemText]);

  const open = useCallback(
    async (id: number): Promise<void> => {
      const ticket = ++openId.current;
      setIsBusy(true);
      try {
        const next = await read(id);
        if (ticket !== openId.current) return;
        setSelected(next);
        setError(undefined);
      } catch (caught) {
        if (ticket !== openId.current) return;
        setError(problemText(caught));
      } finally {
        if (ticket === openId.current) setIsBusy(false);
      }
    },
    [problemText, read],
  );

  useEffect(() => {
    isMounted.current = true;
    void load();
    return () => {
      isMounted.current = false;
      loadId.current += 1;
      openId.current += 1;
    };
  }, [load]);
  const isLinkedKnown = rows.some(({ id }) => id === linkedId);
  useEffect(() => {
    if (isLinkedKnown && linkedId !== null) void open(linkedId);
  }, [isLinkedKnown, linkedId, open]);

  /** Reads the open request again without a word, unless another one was opened meanwhile. */
  const refresh = useCallback(
    async (id: number): Promise<void> => {
      try {
        const next = await read(id);
        if (isMounted.current) setSelected((current) => (current?.id === id ? next : current));
      } catch (caught) {
        if (isMounted.current) setError(problemText(caught));
      }
    },
    [problemText, read],
  );

  /**
   * Takes a step of the open request; `false`: the shop refused it, and the request is shown as it is now. Without a
   * `doneText` nothing is said about a success.
   */
  const step = async (send: () => Promise<TRequest>, doneText?: (request: TRequest) => string): Promise<boolean> => {
    if (!selected) return false;
    setIsBusy(true);
    try {
      const next = await send();
      if (!isMounted.current) return false;
      setSelected(next);
      if (doneText) notify({ tone: 'success', title: doneText(next) });
      await load();
      return true;
    } catch (error) {
      if (!isMounted.current) return false;
      notify({ tone: 'danger', title: problemText(error) });
      if (error instanceof ApiProblem && error.isConflict) await open(selected.id);
      return false;
    } finally {
      if (isMounted.current) setIsBusy(false);
    }
  };

  return {
    rows,
    selected,
    isLoading,
    isBusy,
    error,
    hasFailed: error !== undefined,
    load,
    open,
    refresh,
    show: setSelected,
    step,
  };
};

/** The pages of a list, which follow the request that is open. */
export const usePages = (ids: readonly number[], pageSize: number, selectedId: number | undefined) => {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(ids.length / pageSize));
  const index = selectedId === undefined ? -1 : ids.indexOf(selectedId);

  useEffect(() => {
    if (index >= 0) setPage(Math.floor(index / pageSize) + 1);
  }, [index, pageSize]);

  const from = (Math.min(page, pages) - 1) * pageSize;
  return { page: Math.min(page, pages), pages, setPage, from, to: Math.min(from + pageSize, ids.length) };
};
