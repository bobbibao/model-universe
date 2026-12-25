'use client';

import { useLocale } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useBag } from '@/features/bag/use-bag';
import { isEnglish } from '@/i18n/config';
import { useRouter } from '@/i18n/navigation';
import { ApiProblem, answerOf, visitorApi } from '@/lib/visitor-api';
import type { CheckoutOrder } from './checkout';
import { type OpenCheckout, thankYouPath } from './use-open-checkout';

interface IPlaceOrderOptions {
  readonly checkout: OpenCheckout;
  /** The order was refused: prices or stock may be others by now. */
  readonly onRefused: () => void;
}

/** Sends the order: to its QR payment, or as one that waits for a transfer made by hand. */
export const usePlaceOrder = ({ checkout, onRefused }: IPlaceOrderOptions) => {
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const router = useRouter();
  const { takeOut } = useBag();
  const problemText = useAccountProblem();
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [hasNoQr, setHasNoQr] = useState(false);

  const request = useRef<{ readonly content: string; readonly key: string }>(undefined);
  const hasEnded = checkout.session !== undefined && !checkout.isWaiting;
  useEffect(() => {
    // The key belongs to a checkout that is over; the next one is a new one, also with the same bag.
    if (hasEnded) request.current = undefined;
  }, [hasEnded]);

  /** The same order sent again, after an answer got lost, is placed once. */
  const keyOf = (order: CheckoutOrder): string => {
    const content = JSON.stringify(order);
    if (request.current?.content !== content) request.current = { content, key: crypto.randomUUID() };
    return request.current.key;
  };

  const send = async (order: CheckoutOrder, quoteId: string | null, isByHand: boolean): Promise<void> => {
    const body = { ...order, quoteId, requestKey: keyOf(order) };
    setIsSending(true);
    setProblem(undefined);
    try {
      if (isByHand) {
        const { orderId } = await answerOf(visitorApi().POST('/api/v1/orders', { body }));
        takeOut(order.items);
        router.push(thankYouPath(orderId));
      } else {
        checkout.open(await answerOf(visitorApi().POST('/api/v1/checkout/sessions', { body: { ...body, locale } })));
      }
    } catch (error) {
      if (!isByHand && error instanceof ApiProblem && error.reason === 'PAYMENT_UNAVAILABLE') {
        setHasNoQr(true);
        return;
      }
      setProblem(problemText(error));
      onRefused();
    } finally {
      setIsSending(false);
    }
  };

  return { send, isSending, problem, setProblem, hasNoQr, setHasNoQr };
};
