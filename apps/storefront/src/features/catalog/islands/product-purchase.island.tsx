'use client';

import { useTranslations } from 'next-intl';
import { type RefObject, useState } from 'react';
import { LineIcon } from '@/components/line-icon';
import { PromoIcon } from '@/components/promo-icon';
import { useAddToBag } from '@/features/bag/use-add-to-bag';
import { recordEvent } from '@/features/recommendations/behavior';
import { RestockButtonIsland } from '@/features/saved/islands/restock-button.island';
import { useWishlist } from '@/features/saved/islands/saved-products.island';
import { Link } from '@/i18n/navigation';
import { OwnModelLinks } from '../components/product-services';
import { SaveHeart } from '../components/save-heart';
import type { ProductUnitView } from '../data';
import { ProductHoldIsland } from './product-hold.island';

interface IUnitProps {
  readonly unit: ProductUnitView;
}

const SoldOutBanner = () => {
  const t = useTranslations('product.soldOut');
  return (
    <div className="product-detail-soldout-banner mb-4" role="status">
      <div className="soldout-banner-icon">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </div>
      <div className="soldout-banner-info">
        <strong>{t('title')}</strong>
        <p>{t('text')}</p>
      </div>
    </div>
  );
};

const SaveButton = ({ unit }: IUnitProps) => {
  const t = useTranslations('commerceUX');
  const { isSaved, isBusy, toggle } = useWishlist();
  const isOnList = isSaved(unit.id);
  const label = t(isOnList ? 'unsaveProduct' : 'saveProduct', { name: unit.name });
  return (
    <button
      type="button"
      onClick={() => void toggle(unit.id, unit.name)}
      aria-pressed={isOnList}
      aria-label={label}
      title={label}
      disabled={isBusy(unit.id)}
      className="product-save-button"
    >
      <SaveHeart size={20} />
    </button>
  );
};

interface IQuantityProps {
  readonly quantity: number;
  readonly stock: number;
  readonly onChange: (quantity: number) => void;
}

const Quantity = ({ quantity, stock, onChange }: IQuantityProps) => {
  const t = useTranslations('catalog');
  return (
    <div className="product-quantity" role="group" aria-label={t('quantity')}>
      <button
        type="button"
        onClick={() => {
          onChange(quantity - 1);
        }}
        disabled={quantity <= 1}
        aria-label={t('decrease')}
      >
        −
      </button>
      <output aria-live="polite">{quantity}</output>
      <button
        type="button"
        onClick={() => {
          onChange(quantity + 1);
        }}
        disabled={quantity >= stock}
        aria-label={t('increase')}
      >
        +
      </button>
    </div>
  );
};

export interface IProductPurchaseIslandProps extends IUnitProps {
  /** The model, whichever condition is chosen. */
  readonly listingId: number;
  readonly path: string;
  /** Watched by the bar at the foot, which leads back here. */
  readonly place: RefObject<HTMLDivElement | null>;
}

/** Where the chosen one is bought, saved or held. The page gives it a `key`, so that another one starts again. */
export const ProductPurchaseIsland = ({ unit, listingId, path, place }: IProductPurchaseIslandProps) => {
  const t = useTranslations('catalog');
  const tUx = useTranslations('commerceUX');
  const tProduct = useTranslations('product.soldOut');
  const addToBag = useAddToBag();
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const isInStock = unit.stock > 0;
  const isShopOwned = unit.partnerId === null;

  const add = (): void => {
    const { id: productId, name, salePriceVnd: priceVnd, stock } = unit;
    if (!addToBag({ productId, name, priceVnd, stock }, quantity)) return;
    recordEvent({ eventType: 'add_to_cart', productId: listingId, surface: 'product_detail' });
    setIsAdded(true);
  };

  return (
    <div
      className={`product-purchase ${isInStock ? '' : 'is-out-of-stock'}`}
      id="product-purchase"
      ref={place}
      role="group"
      aria-label={tUx('purchaseActions')}
      tabIndex={-1}
    >
      {isInStock ? null : <SoldOutBanner />}
      <div className={`product-purchase-actions${isInStock ? '' : ' is-restock'}`}>
        {isInStock ? (
          <>
            <Quantity
              quantity={quantity}
              stock={unit.stock}
              onChange={(next) => {
                setQuantity(next);
                setIsAdded(false);
              }}
            />
            <button type="button" onClick={add} className="product-add-button" aria-label={t('addToCart')}>
              <span className="product-add-label-long">{t('addToCart')}</span>
              <span className="product-add-label-short">{tUx('addToCartShort')}</span>
            </button>
          </>
        ) : (
          <RestockButtonIsland productId={unit.id} returnTo={path} className="product-detail-alert-btn" />
        )}
        <SaveButton unit={unit} />
      </div>
      {unit.isHoldable ? <ProductHoldIsland unit={unit} quantity={quantity} path={path} /> : null}
      {isShopOwned ? <OwnModelLinks productId={unit.id} /> : null}
      {isInStock ? (
        <div className="product-purchase-feedback" role="status" aria-live="polite">
          {isAdded ? (
            <>
              <LineIcon name="check" size={18} />
              <span>{tUx('addedToCart')}</span>
              <Link href="/cart">{tUx('viewCart')} →</Link>
            </>
          ) : null}
        </div>
      ) : (
        <p className="detail-restock-hint mt-3">
          <PromoIcon name="info" size={14} />
          <span>{tProduct('hint')}</span>
        </p>
      )}
    </div>
  );
};
