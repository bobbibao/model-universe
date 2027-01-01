import { useTranslations } from 'next-intl';
import { type RefObject, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useAddToBag } from '@/features/bag/hooks/use-add-to-bag';
import { recordEvent } from '@/features/recommendations/utils/behavior';
import { RestockButton } from '@/features/saved/components/restock-button';
import { useWishlist } from '@/features/saved/components/saved-products';
import { WishlistError } from '@/features/saved/components/wishlist-error';
import { Link } from '@/i18n/navigation';
import { messengerWithText } from '@/lib/shop/contact';
import { OwnModelLinks } from './product-services';
import { SaveHeart } from './save-heart';
import type { ProductUnitView } from '../utils/data';
import { ProductHold } from './product-hold';
import { QuantityPicker } from './quantity-picker';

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
  const { isSaved, isUnknown, isLoading, error, errorText, isBusy, toggle } = useWishlist();
  const isOnList = isSaved(unit.id);
  const label = t(isOnList ? 'unsaveProduct' : 'saveProduct', { name: unit.name });
  return (
    <button
      type="button"
      onClick={() => void toggle(unit.id)}
      aria-pressed={isUnknown ? undefined : isOnList}
      aria-busy={isUnknown && (error === undefined || isLoading) ? true : undefined}
      aria-label={label}
      title={isUnknown && errorText ? errorText : label}
      disabled={isBusy(unit.id) || isUnknown}
      className="product-save-button"
    >
      <SaveHeart size={20} />
    </button>
  );
};

const OrderNote = () => <p className="offer-note mt-3">{useTranslations('sellerStore')('orderNote')}</p>;

/** The bag takes no goods of a partner: the shop arranges their sale with the customer. */
const AskToOrder = ({ unit: { name, sku } }: IUnitProps) => {
  const t = useTranslations('sellerStore');
  return (
    <a
      className="product-add-button inline-flex items-center justify-center"
      href={messengerWithText(t('orderMessage', { name, sku }))}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t('askToOrder')}
    </a>
  );
};

export interface IProductPurchaseProps extends IUnitProps {
  /** The model, whichever condition is chosen. */
  readonly listingId: number;
  readonly path: string;
  /** Watched by the bar at the foot, which leads back here. */
  readonly place: RefObject<HTMLDivElement | null>;
}

/** Where the chosen one is bought, saved or held. The page gives it a `key`, so that another one starts again. */
export const ProductPurchase = ({ unit, listingId, path, place }: IProductPurchaseProps) => {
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
        {isInStock && !isShopOwned ? (
          <AskToOrder unit={unit} />
        ) : isInStock ? (
          <>
            <QuantityPicker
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
          <RestockButton productId={unit.id} returnTo={path} className="product-detail-alert-btn" />
        )}
        <SaveButton unit={unit} />
      </div>
      <WishlistError className="product-detail-saved-error" />
      {unit.isHoldable ? <ProductHold unit={unit} quantity={quantity} path={path} /> : null}
      {isShopOwned ? <OwnModelLinks productId={unit.id} /> : <OrderNote />}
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
