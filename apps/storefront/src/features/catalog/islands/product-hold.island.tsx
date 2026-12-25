'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { PromoIcon } from '@/components/promo-icon';
import { HoldRequestDialogIsland } from '@/features/holds/islands/hold-request-dialog.island';
import { useSession } from '@/features/session/islands/session-provider.island';
import { signInPath } from '@/features/session/return-path';
import { Link, useRouter } from '@/i18n/navigation';
import type { ProductUnitView } from '../data';

export interface IProductHoldIslandProps {
  readonly unit: ProductUnitView;
  readonly quantity: number;
  readonly path: string;
}

/** A deposit keeps the goods for a while. */
export const ProductHoldIsland = ({ unit, quantity, path }: IProductHoldIslandProps) => {
  const t = useTranslations('catalog');
  const router = useRouter();
  const { status } = useSession();
  const [isWanted, setIsWanted] = useState(false);
  const isInStock = unit.stock > 0;

  // Somebody may press before the page knows who it is.
  useEffect(() => {
    if (!isWanted || status === 'loading' || status === 'signed-in') return;
    setIsWanted(false);
    router.push(signInPath(path));
  }, [isWanted, status, router, path]);

  return (
    <>
      <div className="product-hold-entry">
        <button
          type="button"
          className="product-hold-button"
          disabled={!isInStock}
          aria-describedby="product-hold-hint"
          onClick={() => {
            setIsWanted(true);
          }}
        >
          <PromoIcon name="calendar" size={19} />
          <span>
            <strong>
              {t('reserve')}
              <PromoIcon name="arrow" size={15} />
            </strong>
            <small id="product-hold-hint">{t(isInStock ? 'reserveHint' : 'reserveUnavailable')}</small>
          </span>
        </button>
        <Link className="product-hold-manage" href="/reservations">
          {t('manageHolds')}
        </Link>
      </div>
      {isWanted && status === 'signed-in' ? (
        <HoldRequestDialogIsland
          productId={unit.id}
          quantity={quantity}
          productName={unit.name}
          productImage={unit.imageUrl}
          unitPriceVnd={unit.listPriceVnd}
          onClose={() => {
            setIsWanted(false);
          }}
        />
      ) : null}
    </>
  );
};
