'use client';

import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { isEnglish } from '@/i18n/config';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { isAwaitingPayment, type Order, type OrderPayment } from '../utils/order';

export type PaymentLink = NonNullable<OrderPayment['link']>;

/** How an order that still needs its money can be paid. `undefined` until the shop said it, or when nothing is due. */
export const useOrderPayment = (order: Order) => {
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [payment, setPayment] = useState<OrderPayment>();
  const [isOpening, setIsOpening] = useState(false);
  const isDue = isAwaitingPayment(order);
  const orderId = order.id;
  const params = { path: { orderId } };

  useEffect(() => {
    if (!isDue) return;
    // The order says that it waits for its money in any case.
    answerOf(visitorApi().GET('/api/v1/orders/{orderId}/payment', { params: { path: { orderId } } })).then(
      setPayment,
      () => undefined,
    );
  }, [orderId, isDue]);

  return {
    payment: isDue ? payment : undefined,
    isOpening,
    /** Asks the bank whether the money came. */
    check: async (): Promise<boolean> => {
      const next = await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/payment/reconcile', { params }));
      if (!next.paid) return false;
      setPayment(next);
      return true;
    },
    openLink: async (): Promise<PaymentLink | undefined> => {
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
        setIsOpening(false);
      }
    },
  };
};
