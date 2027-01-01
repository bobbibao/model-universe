import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useAddToBag } from '@/features/bag/hooks/use-add-to-bag';
import { useRouter } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Order } from '../utils/order';

/** Puts the goods of an order in the bag once more, at today's price and as far as the shop has them. */
export const useBuyAgain = () => {
  const t = useTranslations('purchases');
  const router = useRouter();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const addToBag = useAddToBag();
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const busy = useRef(false);

  const buyAgain = async (order: Order): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setBusyOrderId(order.id);
    try {
      const items = order.items.map(({ productId, quantity }) => ({ productId, quantity }));
      const { lines } = await answerOf(visitorApi().POST('/api/v1/cart/quote', { body: { items } }));
      const added = lines.filter(({ product, productId, quantity, availableStock: stock }) => {
        if (!product || stock < 1) return false;
        const { name, salePriceVnd: priceVnd } = product;
        return addToBag({ productId, name, priceVnd, stock }, Math.min(quantity, stock));
      });
      if (added.length > 0) {
        router.push('/cart');
        return;
      }
      notify({
        tone: 'info',
        title: t('buyAgainUnavailable'),
        action: {
          label: t('browseModels'),
          onClick: () => {
            router.push('/cua-hang');
          },
        },
      });
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      busy.current = false;
      setBusyOrderId(null);
    }
  };

  return { buyAgain, busyOrderId };
};
