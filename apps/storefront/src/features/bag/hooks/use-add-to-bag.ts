'use client';

import { useTranslations } from 'next-intl';
import { useToast } from '@/components/toast';
import { trackAdd } from '@/features/consent/utils/tracking';
import { useRouter } from '@/i18n/navigation';
import { useBag } from './use-bag';

const SHOWN_FOR_MS = 4500;

export interface IBagProduct {
  readonly productId: number;
  readonly name: string;
  readonly priceVnd: number;
  readonly stock: number;
}

/** `true` once the products are in the bag; it never holds more of one than the shop has. */
export const useAddToBag = (): ((product: IBagProduct, quantity?: number) => boolean) => {
  const t = useTranslations('product');
  const router = useRouter();
  const { notify } = useToast();
  const { items, add } = useBag();

  return ({ productId, name, priceVnd, stock }, quantity = 1) => {
    const inBag = items.find((item) => item.productId === productId)?.quantity ?? 0;
    const left = stock - inBag;
    if (quantity > left) {
      notify({ tone: 'danger', title: left > 0 ? t('addMaximum', { count: left }) : t('stockLimit') });
      return false;
    }
    add({ productId, quantity });
    trackAdd({ id: productId, name, priceVnd, quantity });
    notify({
      tone: 'success',
      title: t('addedToBag'),
      durationMs: SHOWN_FOR_MS,
      action: {
        label: t('viewBag'),
        onClick: () => {
          router.push('/cart');
        },
      },
    });
    return true;
  };
};
