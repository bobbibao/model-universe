'use client';

import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { EmptyState } from '@/components/empty-state';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, usePathname } from '@/i18n/navigation';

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
  if (account) return <Fragment key={account.id}>{children}</Fragment>;

  if (status === 'loading')
    return (
      <p role="status" className="mu-note py-8">
        {t('loading')}
      </p>
    );

  if (status === 'failed')
    return (
      <EmptyState icon="shield" title={t('loadFailed')}>
        <button
          type="button"
          className="mu-button"
          onClick={() => {
            void refresh();
          }}
        >
          {t('retry')}
        </button>
      </EmptyState>
    );

  // Only the browser comes here: the server renders the loading state.
  const returnPath = `${pathname}${globalThis.location.search}`;
  return (
    <EmptyState icon="users" title={t('guestTitle')} description={guestIntro ?? t('guestIntro')}>
      <Link href={signInPath(returnPath)} className="mu-button">
        {t('signIn')}
      </Link>
      <Link href="/auth/signup" className="mu-button-secondary">
        {t('signUp')}
      </Link>
    </EmptyState>
  );
};
