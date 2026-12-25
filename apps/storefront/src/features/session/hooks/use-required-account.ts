'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useSession } from '../components/session-provider';
import { signInPath } from '../utils/return-path';

/** The signed-in person of a page only they can read. Everybody else goes to sign in and comes back. */
export const useRequiredAccount = () => {
  const { status, account } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const isGuest = status === 'guest';

  useEffect(() => {
    if (isGuest) router.replace(signInPath(`${pathname}${globalThis.location.search}`));
  }, [isGuest, pathname, router]);

  return account;
};
