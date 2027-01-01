'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { GiftThumb } from '@/components/product/included-gifts';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { ProductGiftView } from '../utils/data';

export interface IProductGiftsProps {
  readonly gifts: readonly ProductGiftView[];
}

/** Gifts the shop may include with this product, with their server-defined rules. */
export const ProductGifts = ({ gifts }: IProductGiftsProps) => {
  const t = useTranslations('product.gifts');
  const { money } = useShopFormat();
  const titleId = useId();
  if (gifts.length === 0) return null;

  return (
    <section className="offer-gifts" aria-labelledby={titleId}>
      <h2 id={titleId} className="offer-gifts-title">
        {t('title')}
      </h2>
      <ul className="offer-gifts-list">
        {gifts.map(({ id, name, imageUrl, minOrderVnd, isPerItem }) => {
          const rules = [
            ...(minOrderVnd > 0 ? [t('minOrder', { amount: money(minOrderVnd) })] : []),
            ...(isPerItem ? [t('perItem')] : []),
          ];
          return (
            <li key={id} className="offer-gift-row">
              <GiftThumb imageUrl={imageUrl} name={name} size="compact" />
              <div className="offer-gift-copy">
                <span className="offer-gift-name">{name}</span>
                {rules.length > 0 && <small className="offer-gift-rule">{rules.join(' · ')}</small>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
