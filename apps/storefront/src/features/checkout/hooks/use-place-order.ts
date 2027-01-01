import { useLocale } from 'next-intl';
import { useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useBag } from '@/features/bag/hooks/use-bag';
import { isEnglish } from '@/i18n/config';
import { useRouter } from '@/i18n/navigation';
import { useRequestKey } from '@/hooks/use-request-key';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { CheckoutOrder } from '../utils/checkout';
import { type OpenCheckout, thankYouPath } from './use-open-checkout';

interface IPlaceOrderOptions {
  readonly accountId: number;
  readonly checkout: OpenCheckout;
  /** Without it the customer transfers by hand and the order exists at once. */
  readonly isOnline: boolean;
  /** The order was refused: prices or stock may be others by now. */
  readonly onRefused: () => void;
}

/** Sends the order: to its QR payment, or as one that waits for a transfer made by hand. */
export const usePlaceOrder = ({ accountId, checkout, isOnline, onRefused }: IPlaceOrderOptions) => {
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const router = useRouter();
  const { takeOut } = useBag();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey({ accountId, scope: isOnline ? 'online-checkout' : 'transfer-order' });
  const [isSending, setIsSending] = useState(false);

  const place = (order: CheckoutOrder, quoteId: string | null): Promise<void> =>
    withKey(order, async (requestKey) => {
      const body = { ...order, quoteId, requestKey };
      if (isOnline) {
        checkout.open(await answerOf(visitorApi().POST('/api/v1/checkout/sessions', { body: { ...body, locale } })));
        return;
      }
      const { orderId } = await answerOf(visitorApi().POST('/api/v1/orders', { body }));
      takeOut(order.items);
      router.push(thankYouPath(orderId));
    });

  const send = async (order: CheckoutOrder, quoteId: string | null): Promise<void> => {
    setIsSending(true);
    try {
      await place(order, quoteId);
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      onRefused();
      // Another tab may have opened a checkout: it is shown instead.
      if (isOnline) await checkout.load().catch(() => undefined);
    } finally {
      setIsSending(false);
    }
  };

  return { send, isSending };
};
