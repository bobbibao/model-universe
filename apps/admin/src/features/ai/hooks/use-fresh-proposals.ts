import { useCallback, useEffect, useRef, useState } from 'react';
import { useRevalidator } from 'react-router';
import { ApiProblem, problemMessage } from '../../../lib/api/api-problem';
import { type IProposal, loadProposals, type ProposalFilter } from '../utils/proposal';

/** The agent works on what it found in the background. */
const REFRESH_MS = 10_000;

interface IRefreshed {
  /** What the route had loaded when this was asked: a newer answer of the route wins. */
  readonly loaded: readonly IProposal[];
  readonly proposals: readonly IProposal[];
  readonly problem?: string;
}

/**
 * The proposals of the route, asked for again while the page is open. When that fails the list on screen stays, with the
 * reason beside it; a refused session goes to the page of the route.
 */
export const useFreshProposals = (filter: ProposalFilter, loaded: readonly IProposal[]) => {
  const { state, revalidate } = useRevalidator();
  const isAsking = useRef(false);
  const [refreshed, setRefreshed] = useState<IRefreshed>();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const current = refreshed?.loaded === loaded ? refreshed : { loaded, proposals: loaded };

  const refresh = useCallback(async (): Promise<void> => {
    if (isAsking.current) return;
    isAsking.current = true;
    setIsRefreshing(true);
    try {
      setRefreshed({ loaded, proposals: await loadProposals(filter) });
    } catch (error) {
      if (error instanceof ApiProblem && (error.status === 401 || error.status === 403)) await revalidate();
      else
        setRefreshed((before) => ({
          loaded,
          proposals: before?.loaded === loaded ? before.proposals : loaded,
          problem: problemMessage(error),
        }));
    } finally {
      isAsking.current = false;
      setIsRefreshing(false);
    }
  }, [filter, loaded, revalidate]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && state === 'idle') void refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh, state]);

  return { proposals: current.proposals, problem: current.problem, isRefreshing, refresh };
};
