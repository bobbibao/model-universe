'use client';

import { useToast } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { usePathname, useRouter } from '@/i18n/navigation';

interface IAnswer<TItem> {
  readonly ownerId: number;
  readonly items?: readonly TItem[] | undefined;
  readonly error?: unknown;
}

export interface IOwnList<TItem> {
  /** `undefined` for a guest, and until the server has answered. */
  readonly items: readonly TItem[] | undefined;
  readonly error: unknown;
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
  const [busyIds, setBusyIds] = useState<readonly number[]>([]);
  const ownerId = account?.id;

  const reload = useCallback(async (): Promise<void> => {
    if (ownerId === undefined) return;
    try {
      setAnswer({ ownerId, items: await load() });
    } catch (error) {
      setAnswer({ ownerId, error });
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
    reload,
    isBusy: (productId) => busyIds.includes(productId),
    change,
  };
};

/** `true` when somebody is signed in; a guest is offered to sign in and to come back to this page. */
export const useMember = (): ((title: string) => boolean) => {
  const t = useTranslations('saved');
  const { status } = useSession();
  const { notify } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  return (title) => {
    if (status === 'signed-in') return true;
    if (status === 'loading') return false;
    notify({
      title,
      description: t('signInHint'),
      action: {
        label: t('signIn'),
        onClick: () => {
          router.push(signInPath(`${pathname}${globalThis.location.search}`));
        },
      },
    });
    return false;
  };
};
