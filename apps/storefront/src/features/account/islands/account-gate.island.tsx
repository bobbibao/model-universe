'use client';

import { Button, EmptyState, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { createContext, useContext, type ReactNode } from 'react';
import { useSession, type Account } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, usePathname } from '@/i18n/navigation';

const AccountContext = createContext<Account | undefined>(undefined);

/** The signed-in person; only inside of `AccountGateIsland`. */
export const useAccount = (): Account => {
  const account = useContext(AccountContext);
  if (!account) throw new Error('This part of the page needs a signed-in person.');
  return account;
};

export interface IAccountGateIslandProps {
  /** What signing in is good for on this page. */
  readonly guestIntro?: string | undefined;
  readonly children: ReactNode;
}

/** Shows the pages of an account to its owner, and the way to sign in to everybody else. */
export const AccountGateIsland = ({ children, guestIntro }: IAccountGateIslandProps) => {
  const t = useTranslations('account');
  const pathname = usePathname();
  const { status, account, refresh } = useSession();

  // Another person in the same tab starts with empty forms.
  if (account)
    return (
      <AccountContext key={account.id} value={account}>
        {children}
      </AccountContext>
    );

  if (status === 'loading')
    return (
      <div role="status" className="grid gap-6 md:grid-cols-2">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-56 rounded-panel" />
        <Skeleton className="h-56 rounded-panel" />
      </div>
    );

  if (status === 'failed')
    return (
      <EmptyState
        iconName="alert"
        title={t('loadFailed')}
        action={
          <Button
            type="button"
            onClick={() => {
              void refresh();
            }}
          >
            {t('retry')}
          </Button>
        }
      />
    );

  // Only the browser comes here: the server renders the loading state.
  const returnPath = `${pathname}${globalThis.location.search}`;
  return (
    <EmptyState
      iconName="user"
      title={t('guestTitle')}
      description={guestIntro ?? t('guestIntro')}
      action={
        <Button asChild>
          <Link href={signInPath(returnPath)}>{t('signIn')}</Link>
        </Button>
      }
      secondaryAction={
        <Button asChild variant="secondary">
          <Link href="/auth/signup">{t('signUp')}</Link>
        </Button>
      }
    />
  );
};
