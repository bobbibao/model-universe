import { useToast } from '@/components/feedback/toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';

interface IAnswer<TItem> {
  readonly ownerId: number;
  readonly items?: readonly TItem[] | undefined;
  readonly error?: unknown;
}

export interface IOwnList<TItem> {
  /** `undefined` for a guest, and until the server has answered. */
  readonly items: readonly TItem[] | undefined;
  readonly error: unknown;
  readonly isLoading: boolean;
  readonly reload: () => Promise<void>;
  readonly isBusy: (productId: number) => boolean;
  /** Sends one change and reads the list again; `false` when the shop refused it, which the customer is told. */
  readonly change: (productId: number, send: () => Promise<unknown>) => Promise<boolean>;
}

/** The products a customer keeps on the server. `load` keeps its identity between renders. */
export const useOwnList = <TItem>(load: () => Promise<readonly TItem[]>): IOwnList<TItem> => {
  const { account } = useSession();
  const { notify } = useToast();
  const problemText = useAccountProblem('saved.refusals');
  const [answer, setAnswer] = useState<IAnswer<TItem>>();
  const [isLoading, setIsLoading] = useState(false);
  const [busyIds, setBusyIds] = useState<readonly number[]>([]);
  const latestCall = useRef(0);
  const ownerId = account?.id;

  const reload = useCallback(async (): Promise<void> => {
    latestCall.current += 1;
    const call = latestCall.current;
    if (ownerId === undefined) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const items = await load();
      if (latestCall.current === call) setAnswer({ ownerId, items });
    } catch (error) {
      if (latestCall.current === call) setAnswer({ ownerId, error });
    } finally {
      if (latestCall.current === call) setIsLoading(false);
    }
  }, [load, ownerId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const change = async (productId: number, send: () => Promise<unknown>): Promise<boolean> => {
    setBusyIds((current) => [...current, productId]);
    try {
      await send();
      return true;
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      return false;
    } finally {
      await reload();
      setBusyIds((current) => current.filter((id) => id !== productId));
    }
  };

  // The answer for the person who was signed in before is not shown to the next one.
  const own = answer?.ownerId === ownerId ? answer : undefined;
  return {
    items: own?.items,
    error: own?.error,
    isLoading,
    reload,
    isBusy: (productId) => busyIds.includes(productId),
    change,
  };
};
