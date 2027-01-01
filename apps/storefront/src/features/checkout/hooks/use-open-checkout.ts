import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useTakeOrdered } from '@/features/bag/hooks/use-take-ordered';
import { useRouter } from '@/i18n/navigation';
import { usePolling } from '@/hooks/use-polling';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { CheckoutSession } from '../utils/checkout';

const SHOWN_INTERVAL_MS = 3000;
const HIDDEN_INTERVAL_MS = 10_000;
/** The last checkout of this browser: one that was paid elsewhere meanwhile takes its goods out of the bag. */
const STORAGE_KEY = 'model-universe.checkout-session.v2';

export const thankYouPath = (orderId: number): string => `/thank-you?orderId=${String(orderId)}`;

const WAITING: ReadonlySet<CheckoutSession['status']> = new Set(['OPEN', 'PAID']);

const remembered = (): number | null => {
  try {
    return Number(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
};
const remember = ({ id, status }: CheckoutSession): void => {
  try {
    if (WAITING.has(status)) localStorage.setItem(STORAGE_KEY, String(id));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the server still knows the open one.
  }
};

const readSession = (sessionId: number): Promise<CheckoutSession> =>
  answerOf(visitorApi().GET('/api/v1/checkout/sessions/{sessionId}', { params: { path: { sessionId } } }));

/** The checkout of the customer that waits for its payment: the shop allows one at a time. */
export const useOpenCheckout = () => {
  const t = useTranslations('checkout');
  const router = useRouter();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const takeOrdered = useTakeOrdered();
  const [session, setSession] = useState<CheckoutSession>();
  const [isShown, setIsShown] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const cancelling = useRef(false);
  const id = session?.id;
  const isWaiting = session !== undefined && WAITING.has(session.status);

  const take = useCallback(
    (next: CheckoutSession): void => {
      remember(next);
      if (next.status === 'CANCELLED') setIsShown(false);
      setSession(next.status === 'CANCELLED' ? undefined : next);
      if (next.status !== 'COMPLETED' || next.orderId === null) return;
      void takeOrdered(next.orderId);
      notify({ tone: 'success', title: t('paidToast') });
      router.push(thankYouPath(next.orderId));
    },
    [takeOrdered, notify, t, router],
  );

  const load = useCallback(async (): Promise<void> => {
    const last = remembered();
    const [known, openList] = await Promise.all([
      last === null ? Promise.resolve(undefined) : readSession(last).catch(() => undefined),
      answerOf(visitorApi().GET('/api/v1/checkout/sessions')).catch(() => []),
    ]);
    if (known) take(known);
    if (known?.status === 'COMPLETED') return;
    const [open] = openList;
    // Both were asked at once: of the same checkout, the list may tell the older state.
    if (open && open.id !== known?.id) take(open);
  }, [take]);

  useEffect(() => {
    // A page without it still sells: opening a second checkout is refused with the reason.
    load()
      .catch(() => undefined)
      .finally(() => {
        setIsLoading(false);
      });
    // Once, when the page opens.
  }, []);

  usePolling(
    async () => {
      if (id !== undefined) take(await readSession(id));
    },
    isShown ? SHOWN_INTERVAL_MS : HIDDEN_INTERVAL_MS,
    isWaiting,
  );

  return {
    session,
    isWaiting,
    isShown,
    isLoading,
    isCancelling,
    load,
    /** Shows a checkout that was just opened. */
    open: (next: CheckoutSession): void => {
      take(next);
      setIsShown(true);
    },
    show: (): void => {
      setIsShown(true);
    },
    /** What still waits stays above the bag. */
    hide: (): void => {
      setIsShown(false);
    },
    cancel: async (): Promise<void> => {
      if (id === undefined || cancelling.current) return;
      cancelling.current = true;
      setIsCancelling(true);
      const params = { path: { sessionId: id } };
      try {
        take(await answerOf(visitorApi().POST('/api/v1/checkout/sessions/{sessionId}/cancel', { params })));
      } catch (error) {
        notify({ tone: 'danger', title: problemText(error) });
      } finally {
        cancelling.current = false;
        setIsCancelling(false);
      }
    },
  };
};

export type OpenCheckout = ReturnType<typeof useOpenCheckout>;
