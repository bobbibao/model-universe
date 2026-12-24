'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useSession } from './islands/session-provider.island';

/** Whoever opens the page signed in already goes on to `path`. */
export const useGuestsOnly = (path: string): void => {
  const router = useRouter();
  const { status } = useSession();
  const wasGuest = useRef(false);

  useEffect(() => {
    if (status === 'guest') wasGuest.current = true;
    if (status === 'signed-in' && !wasGuest.current) router.replace(path);
  }, [status, router, path]);
};
