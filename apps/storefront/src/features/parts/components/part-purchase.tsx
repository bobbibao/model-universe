import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { useAddToBag } from '@/features/bag/hooks/use-add-to-bag';
import { QuantityPicker } from '@/features/catalog/components/quantity-picker';
import { Link } from '@/i18n/navigation';
import type { PartView } from '../utils/data';

export interface IPartPurchaseProps {
  readonly part: PartView;
}

/** How many are left and the way into the bag. */
export const PartPurchase = ({ part: { id, name, salePriceVnd, stock } }: IPartPurchaseProps) => {
  const t = useTranslations('parts');
  const tCatalog = useTranslations('catalog');
  const tUx = useTranslations('commerceUX');
  const addToBag = useAddToBag();
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);

  if (stock <= 0) {
    return (
      <p className="part-stock is-soldout" role="status">
        {t('soldOutNow')}
      </p>
    );
  }
  return (
    <div className="product-purchase" role="group" aria-label={tUx('purchaseActions')}>
      <p className="part-stock">{t('left', { count: stock })}</p>
      <div className="product-purchase-actions">
        <QuantityPicker
          quantity={quantity}
          stock={stock}
          onChange={(next) => {
            setQuantity(next);
            setIsAdded(false);
          }}
        />
        <button
          type="button"
          className="product-add-button"
          aria-label={tCatalog('addToCart')}
          onClick={() => {
            if (addToBag({ productId: id, name, priceVnd: salePriceVnd, stock }, quantity)) setIsAdded(true);
          }}
        >
          <span className="product-add-label-long">{tCatalog('addToCart')}</span>
          <span className="product-add-label-short">{tUx('addToCartShort')}</span>
        </button>
      </div>
      <div className="product-purchase-feedback" role="status" aria-live="polite">
        {isAdded ? (
          <>
            <LineIcon name="check" size={18} />
            <span>{tUx('addedToCart')}</span>
            <Link href="/cart">{tUx('viewCart')} →</Link>
          </>
        ) : null}
      </div>
    </div>
  );
};
