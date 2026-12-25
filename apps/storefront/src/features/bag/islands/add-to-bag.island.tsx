'use client';

import { Button, Icon, QuantityStepper } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { trackAdd } from '@/features/consent/tracking';
import { recordEvent } from '@/features/recommendations/behavior';
import { Link, useRouter } from '@/i18n/navigation';
import { useBag } from '../use-bag';

export interface IAddToBagIslandProps {
  readonly productId: number;
  readonly name: string;
  readonly priceVnd: number;
  readonly stock: number;
  /** Whether a deposit can keep it. */
  readonly isHoldable: boolean;
}

/** For goods in stock. The page has to give it a `key` for each product, so that the quantity starts again. */
export const AddToBagIsland = ({ productId, name, priceVnd, stock, isHoldable }: IAddToBagIslandProps) => {
  const t = useTranslations('product');
  const router = useRouter();
  const { notify } = useToast();
  const { items, isReady, add } = useBag();
  const [quantity, setQuantity] = useState(1);
  const inBag = items.find((item) => item.productId === productId)?.quantity ?? 0;
  const left = Math.max(0, stock - inBag);

  const handleAdd = (): void => {
    const added = Math.min(quantity, left);
    add({ productId, quantity: added });
    trackAdd({ id: productId, name, priceVnd, quantity: added });
    recordEvent({ eventType: 'add_to_cart', productId, surface: 'product_detail' });
    setQuantity(1);
    notify({
      tone: 'success',
      title: t('addedToBag'),
      description: name,
      action: {
        label: t('viewBag'),
        onClick: () => {
          router.push('/cart');
        },
      },
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper
          value={Math.min(quantity, Math.max(1, left))}
          min={1}
          max={Math.max(1, left)}
          isDisabled={left === 0}
          decreaseLabel={t('decrease')}
          increaseLabel={t('increase')}
          quantityLabel={t('quantity')}
          onValueChange={setQuantity}
        />
        <Button
          type="button"
          size="lg"
          disabled={!isReady || left === 0}
          onClick={handleAdd}
          className="grow sm:grow-0"
        >
          <Icon name="bag" size={18} />
          {t('addToBag')}
        </Button>
        {isHoldable ? (
          <Button asChild size="lg" variant="secondary" className="grow sm:grow-0">
            <Link href={`/reservations?product=${String(productId)}&quantity=${String(quantity)}`}>
              <Icon name="calendar" size={18} />
              {t('hold')}
            </Link>
          </Button>
        ) : null}
      </div>
      {inBag > 0 ? (
        <p className="mt-2 text-sm text-muted" role="status">
          {t(left === 0 ? 'allInBag' : 'inBag', { count: inBag })}
        </p>
      ) : null}
    </div>
  );
};
