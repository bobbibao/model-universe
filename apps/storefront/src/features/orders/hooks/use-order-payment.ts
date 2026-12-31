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
  const [hasFailed, setHasFailed] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const opening = useRef(false);
  const requestId = useRef(0);
  const isDue = isAwaitingPayment(order);
  const orderId = order.id;
  const params = { path: { orderId } };

  const reload = useCallback(async (): Promise<void> => {
    if (!isDue) return;
    const ticket = ++requestId.current;
    setIsLoading(true);
    setHasFailed(false);
    try {
      const next = await answerOf(
        visitorApi().GET('/api/v1/orders/{orderId}/payment', { params: { path: { orderId } } }),
      );
      if (ticket === requestId.current) setPayment(next);
    } catch {
      if (ticket === requestId.current) setHasFailed(true);
    } finally {
      if (ticket === requestId.current) setIsLoading(false);
    }
  }, [orderId, isDue]);

  useEffect(() => {
    if (!isDue) return undefined;
    void reload();
    return () => {
      requestId.current += 1;
    };
  }, [reload, isDue]);

  return {
    payment: isDue ? payment : undefined,
    isDue,
    isLoading: isDue && isLoading,
    hasFailed: isDue && hasFailed,
    isOpening,
    reload,
    /** Asks the bank whether the money came. */
    check: async (): Promise<boolean> => {
      const next = await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/payment/reconcile', { params }));
      if (!next.paid) return false;
      setPayment(next);
      return true;
    },
    openLink: async (): Promise<PaymentLink | undefined> => {
      if (opening.current) return undefined;
      opening.current = true;
      setIsOpening(true);
      try {
        const link = await answerOf(
          visitorApi().POST('/api/v1/orders/{orderId}/payment-link', { params, body: { locale } }),
        );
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
