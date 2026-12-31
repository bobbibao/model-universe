import { useToast } from '@/components/feedback/toast';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';
import { ApiProblem } from '@/lib/api/visitor-api';

interface IAnswer<TItem> {
  readonly ownerId: number;
  readonly items?: readonly TItem[] | undefined;
  readonly error?: unknown;
  readonly errorText?: string | undefined;
}

export interface IOwnList<TItem> {
  /** `undefined` for a guest, and until the server has answered. */
  readonly items: readonly TItem[] | undefined;
  readonly error: unknown;
  readonly errorText: string | undefined;
  readonly isLoading: boolean;
  readonly reload: () => Promise<void>;
  readonly isBusy: (productId: number) => boolean;
  /** Sends one change and reads the list again; `false` when the shop refused it, which the customer is told. */
  readonly change: (productId: number, send: () => Promise<unknown>, onSignedOut?: () => void) => Promise<boolean>;
}

interface IBusyState {
  readonly ownerId: number | undefined;
  readonly generation: number;
  readonly ids: readonly number[];
}

/** The products a customer keeps on the server. `load` keeps its identity between renders. */
export const useOwnList = <TItem>(load: () => Promise<readonly TItem[]>): IOwnList<TItem> => {
  const t = useTranslations('saved');
  const { account } = useSession();
  const { notify } = useToast();
  const problemText = useAccountProblem('saved.refusals');
  const [answer, setAnswer] = useState<IAnswer<TItem>>();
  const [isLoading, setIsLoading] = useState(false);
  const [busy, setBusy] = useState<IBusyState>({ ownerId: undefined, generation: 0, ids: [] });
  const accountGeneration = useRef(0);
  const latestCall = useRef(0);
  const ownerId = account?.id;

  const reload = useCallback(async (): Promise<void> => {
    latestCall.current += 1;
    const call = latestCall.current;
    const generation = accountGeneration.current;
    setBusy((current) => (current.generation === generation ? current : { ownerId, generation, ids: [] }));
    if (ownerId === undefined) {
      setAnswer(undefined);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const items = await load();
      if (latestCall.current === call && accountGeneration.current === generation) setAnswer({ ownerId, items });
    } catch (error) {
      if (latestCall.current !== call || accountGeneration.current !== generation) return;
      const errorText = problemText(error);
      setAnswer({ ownerId, error, errorText });
    } finally {
      if (latestCall.current === call && accountGeneration.current === generation) setIsLoading(false);
    }
  }, [load, ownerId, problemText]);

  useEffect(() => {
    accountGeneration.current += 1;
  }, [ownerId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const change = async (
    productId: number,
    send: () => Promise<unknown>,
    onSignedOut?: () => void,
  ): Promise<boolean> => {
    const generation = accountGeneration.current;
    setBusy((current) => ({
      ownerId,
      generation,
      ids: current.generation === generation ? [...current.ids, productId] : [productId],
    }));
    let hasChanged = false;
    let isSignedOut = false;
    try {
      await send();
      hasChanged = true;
    } catch (error) {
      if (accountGeneration.current !== generation) return false;
      isSignedOut = error instanceof ApiProblem && error.isSignedOut;
      notify({
        tone: 'danger',
        title: problemText(error),
        ...(isSignedOut && onSignedOut ? { action: { label: t('signIn'), onClick: onSignedOut } } : {}),
      });
    } finally {
      if (accountGeneration.current === generation) {
        if (!isSignedOut) await reload();
        setBusy((current) =>
          current.generation === generation
            ? { ...current, ids: current.ids.filter((id) => id !== productId) }
            : current,
        );
      }
    }
    return hasChanged && accountGeneration.current === generation;
  };

  // The answer for the person who was signed in before is not shown to the next one.
  const own = answer?.ownerId === ownerId ? answer : undefined;
  return {
    items: own?.items,
    error: own?.error,
    errorText: own?.errorText,
    isLoading,
    reload,
    isBusy: (productId) => busy.ownerId === ownerId && busy.ids.includes(productId),
    change,
  };
};
