import { useLocale } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { isEnglish } from '@/i18n/config';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { isAwaitingPayment, type Order, type OrderPayment } from '../utils/order';

export type PaymentLink = NonNullable<OrderPayment['link']>;

/** How an order that still needs its money can be paid. `undefined` until the shop said it, or when nothing is due. */
export const useOrderPayment = (order: Order) => {
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [payment, setPayment] = useState<OrderPayment>();
  const [isLoading, setIsLoading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [isChecking, setIsChecking] = useState(false);
  const [checkProblem, setCheckProblem] = useState<string>();
  const [isOpening, setIsOpening] = useState(false);
  const opening = useRef(false);
  const requestId = useRef(0);
  const checkId = useRef(0);
  const activeCheck = useRef<number | null>(null);
  const isDue = isAwaitingPayment(order);
  const orderId = order.id;

  const reload = useCallback(async (): Promise<void> => {
    if (!isDue) return;
    const ticket = ++requestId.current;
    activeCheck.current = null;
    setIsLoading(true);
    setIsChecking(false);
    setProblem(undefined);
    setCheckProblem(undefined);
    try {
      const next = await answerOf(
        visitorApi().GET('/api/v1/orders/{orderId}/payment', { params: { path: { orderId } } }),
      );
      if (ticket === requestId.current) setPayment(next);
    } catch (error) {
      if (ticket === requestId.current) setProblem(problemText(error));
    } finally {
      if (ticket === requestId.current) setIsLoading(false);
    }
  }, [orderId, isDue, problemText]);

  useEffect(() => {
    if (!isDue) return undefined;
    void reload();
    return () => {
      requestId.current += 1;
      activeCheck.current = null;
    };
  }, [reload, isDue]);

  /** Asks the bank whether the money came. */
  const check = useCallback(async (): Promise<boolean> => {
    if (!isDue || activeCheck.current !== null) return false;
    const generation = requestId.current;
    const ticket = ++checkId.current;
    activeCheck.current = ticket;
    setIsChecking(true);
    setCheckProblem(undefined);
    try {
      const next = await answerOf(
        visitorApi().POST('/api/v1/orders/{orderId}/payment/reconcile', { params: { path: { orderId } } }),
      );
      if (generation !== requestId.current) return false;
      if (!next.paid) return false;
      setPayment(next);
      return true;
    } catch (error) {
      if (generation === requestId.current) setCheckProblem(problemText(error));
      return false;
    } finally {
      if (activeCheck.current === ticket) {
        activeCheck.current = null;
        setIsChecking(false);
      }
    }
  }, [orderId, isDue, problemText]);

  return {
    payment: isDue ? payment : undefined,
    isDue,
    isLoading: isDue && isLoading,
    problem: isDue ? problem : undefined,
    hasFailed: isDue && problem !== undefined,
    isChecking: isDue && isChecking,
    checkProblem: isDue ? checkProblem : undefined,
    isOpening,
    reload,
    check,
    openLink: async (): Promise<PaymentLink | undefined> => {
      if (opening.current) return undefined;
      opening.current = true;
      setIsOpening(true);
      try {
        const link = await answerOf(
          visitorApi().POST('/api/v1/orders/{orderId}/payment-link', {
            params: { path: { orderId } },
            body: { locale },
          }),
        );
        setCheckProblem(undefined);
        setPayment((current) => current && { ...current, link });
        return link;
      } catch (error) {
        notify({ tone: 'danger', title: problemText(error) });
        return undefined;
      } finally {
        opening.current = false;
        setIsOpening(false);
      }
    },
  };
};
