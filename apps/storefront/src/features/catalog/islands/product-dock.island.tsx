'use client';

import { useTranslations } from 'next-intl';
import { type RefObject, useEffect, useState } from 'react';

const TARGET = '.product-add-button, .product-purchase-actions .restock-action a';

export interface IProductDockIslandProps {
  readonly name: string;
  readonly condition: string;
  readonly price: string;
  readonly isInStock: boolean;
  /** Where the product is bought, or where to ask for news of it. */
  readonly place: RefObject<HTMLDivElement | null>;
}

/** Once the way to buy is out of sight, a bar at the foot of the window leads back to it. */
export const ProductDockIsland = ({ name, condition, price, isInStock, place }: IProductDockIslandProps) => {
  const t = useTranslations('commerceUX');
  const tRestock = useTranslations('customerTools');
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    if (!place.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      setIsInView(entries.at(-1)?.isIntersecting ?? true);
    });
    observer.observe(place.current);
    return () => {
      observer.disconnect();
    };
  }, [place]);

  const goBack = (): void => {
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    place.current?.scrollIntoView({ behavior: isStill ? 'instant' : 'smooth', block: 'center' });
    const target = place.current?.querySelector<HTMLElement>(TARGET);
    (target && !target.matches(':disabled') ? target : place.current)?.focus({ preventScroll: true });
  };

  if (isInView) return null;
  return (
    <div className="product-dock" role="group" aria-label={t('purchaseActions')}>
      <div>
        <strong>{name}</strong>
        <span>
          {condition} · {price}
        </span>
      </div>
      <button
        type="button"
        className="mu-button"
        aria-label={isInStock ? undefined : tRestock('startAlert')}
        onClick={goBack}
      >
        {isInStock ? (
          t('chooseAndBuy')
        ) : (
          <>
            <span className="product-dock-label-long">{tRestock('startAlert')}</span>
            <span className="product-dock-label-short">{t('dockAlertShort')}</span>
          </>
        )}{' '}
        <span aria-hidden="true">↑</span>
      </button>
    </div>
  );
};
