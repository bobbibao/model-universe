'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';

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
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setRows(await list());
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  }, [list]);

  const open = useCallback(
    async (id: number): Promise<void> => {
      setIsBusy(true);
      try {
        setSelected(await read(id));
      } catch {
        setHasFailed(true);
      } finally {
        setIsBusy(false);
      }
    },
    [read],
  );

  useEffect(() => {
    void load();
  }, [load]);
  const isLinkedKnown = rows.some(({ id }) => id === linkedId);
  useEffect(() => {
    if (isLinkedKnown && linkedId !== null) void open(linkedId);
  }, [isLinkedKnown, linkedId, open]);

  /** Takes a step of the open request. After a refusal it shows the request as it is now. */
  const step = async (send: () => Promise<TRequest>, doneText: (request: TRequest) => string): Promise<void> => {
    if (!selected) return;
    setIsBusy(true);
    try {
      const next = await send();
      setSelected(next);
      notify({ tone: 'success', title: doneText(next) });
      await load();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      await open(selected.id);
    } finally {
      setIsBusy(false);
    }
  };

  return { rows, selected, setSelected, isBusy, setIsBusy, hasFailed, load, open, step };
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
