'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTakeOrdered } from '@/features/bag/use-take-ordered';
import { useRouter } from '@/i18n/navigation';
import { usePolling } from '@/lib/use-polling';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { CheckoutSession } from './checkout';

const SHOWN_INTERVAL_MS = 3000;
const HIDDEN_INTERVAL_MS = 10_000;

export const thankYouPath = (orderId: number): string => `/thank-you?orderId=${String(orderId)}`;

const WAITING: ReadonlySet<CheckoutSession['status']> = new Set(['OPEN', 'PAID']);

/** The checkout of the customer that waits for its payment: the shop allows one at a time. */
export const useOpenCheckout = () => {
  const router = useRouter();
  const takeOrdered = useTakeOrdered();
  const [session, setSession] = useState<CheckoutSession>();
  const [isShown, setIsShown] = useState(false);
  const id = session?.id;
  const isWaiting = session !== undefined && WAITING.has(session.status);

  const take = useCallback(
    (next: CheckoutSession): void => {
      setSession(next);
      if (next.status !== 'COMPLETED' || next.orderId === null) return;
      void takeOrdered(next.orderId);
      router.push(thankYouPath(next.orderId));
    },
    [takeOrdered, router],
  );

  useEffect(() => {
    // A page without it still sells: opening a second checkout is refused with the reason.
    answerOf(visitorApi().GET('/api/v1/checkout/sessions')).then(
      ([open]) => {
        if (open) setSession((current) => current ?? open);
      },
      () => undefined,
    );
  }, []);

  usePolling(
    async () => {
      if (id === undefined) return;
      const params = { path: { sessionId: id } };
      take(await answerOf(visitorApi().GET('/api/v1/checkout/sessions/{sessionId}', { params })));
    },
    isShown ? SHOWN_INTERVAL_MS : HIDDEN_INTERVAL_MS,
    isWaiting,
  );

  return {
    session,
    isWaiting,
    isShown,
    /** Shows a checkout that was just opened. */
    open: (next: CheckoutSession): void => {
      take(next);
      setIsShown(true);
    },
    show: (): void => {
      setIsShown(true);
    },
    /** What is over goes away; what still waits stays above the bag. */
    hide: (): void => {
      setIsShown(false);
      if (!isWaiting) setSession(undefined);
    },
    cancel: async (): Promise<void> => {
      if (id === undefined) return;
      const params = { path: { sessionId: id } };
      take(await answerOf(visitorApi().POST('/api/v1/checkout/sessions/{sessionId}/cancel', { params })));
    },
  };
};

export type OpenCheckout = ReturnType<typeof useOpenCheckout>;
