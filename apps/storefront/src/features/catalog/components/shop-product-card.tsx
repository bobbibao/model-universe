'use client';

import { useCountdown } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { compactCount, PriceTag } from '@/components/product/price-tag';
import { ProductStage } from '@/components/product/product-stage';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useFreeShipping, useHasGift } from '@/features/promotions/components/shop-offers';
import { RestockButton } from '@/features/saved/components/restock-button';
import { useWishlist } from '@/features/saved/components/saved-products';
import { WishlistError } from '@/features/saved/components/wishlist-error';
import { Link } from '@/i18n/navigation';
import { AddToBagButton } from './add-to-bag-button';
import { SaveHeart } from './save-heart';
import { type IShopProductCardData, shortConditionLabel } from '../utils/product-card';
import '@/features/sales/styles/sales.css';
import '../styles/product-save.css';

const DAY_MS = 86_400_000;
/** A sale that ends later than this is not yet worth a clock. */
const CLOCK_FROM_MS = 3 * DAY_MS;
const SCARCE_FROM = 3;
const STAR = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z';

interface ICardPartProps {
  readonly product: IShopProductCardData;
}

export interface IShopProductCardProps extends ICardPartProps {
  readonly isPriority?: boolean | undefined;
}

const Photo = ({ product, isPriority = false }: IShopProductCardProps) => {
  const t = useTranslations('catalog');
  const tTile = useTranslations('productTile');
  const { stock, discountPercent, salePriceVnd, listPriceVnd } = product;
  const isSale = discountPercent > 0 && salePriceVnd < listPriceVnd;
  const paidVnd = isSale ? salePriceVnd : listPriceVnd;
  const isFreeShipping = useFreeShipping().some(({ minOrderVnd }) => paidVnd >= minOrderVnd);
  const hasGift = useHasGift(Number(product.id));
  return (
    <Link href={product.href} className="mu-product-photo overflow-hidden">
      <ProductStage
        src={product.imageUrl}
        alt={product.name}
        priority={isPriority}
        sizes="(min-width: 1440px) 320px, (min-width: 1024px) 28vw, (min-width: 640px) 33vw, 50vw"
        className="studio-card-stage"
      />
      <div className="product-tile-badges">
        <div className="tile-condition-badges">
          <span className={`tile-condition ${product.isNew ? 'is-new' : 'is-preowned'}`}>
            {product.isNew ? t('new') : product.conditionBadge.replace(/^2hand\b/, t('preowned'))}
          </span>
        </div>
        {stock <= 0 ? <span className="tile-soldout">{t('soldOut')}</span> : null}
        {stock > 0 && isSale ? <span className="tile-ribbon">-{discountPercent}%</span> : null}
      </div>
      {stock > 0 && product.isShopOwned && (isFreeShipping || hasGift) ? (
        <div className="tile-offers">
          {hasGift ? (
            <span className="tile-gift">
              <PromoIcon name="gift" size={14} />
              {tTile('gift')}
            </span>
          ) : null}
          {isFreeShipping ? (
            <span className="tile-freeship">
              <PromoIcon name="truck" size={14} />
              {tTile('freeship')}
            </span>
          ) : null}
        </div>
      ) : null}
    </Link>
  );
};

const SaveButton = ({ product }: ICardPartProps) => {
  const t = useTranslations('commerceUX');
  const { isSaved, isUnknown, isLoading, error, errorText, isBusy, toggle } = useWishlist();
  const productId = Number(product.id);
  const isOnList = isSaved(productId);
  return (
    <button
      type="button"
      className="product-tile-save"
      aria-pressed={isUnknown ? undefined : isOnList}
      aria-busy={isUnknown && (error === undefined || isLoading) ? true : undefined}
      aria-label={t(isOnList ? 'unsaveProduct' : 'saveProduct', { name: product.name })}
      title={isUnknown ? errorText : undefined}
      disabled={isBusy(productId) || isUnknown}
      onClick={() => void toggle(productId)}
    >
      <SaveHeart size={18} />
    </button>
  );
};

const Tags = ({ product: { scale, isOutlet, conditions } }: ICardPartProps) => {
  const t = useTranslations('productTile');
  const [first] = conditions;
  return (
    <div className="product-tile-tags">
      {scale ? <span>{scale}</span> : null}
      {isOutlet ? <span>{t('outlet')}</span> : null}
      {first === undefined ? null : (
        <span className="product-tile-condition-tag" title={first}>
          {shortConditionLabel(first)}
        </span>
      )}
      {conditions.length > 1 ? (
        <span className="product-tile-condition-tag" title={conditions.join(' · ')}>
          +{conditions.length - 1}
        </span>
      ) : null}
    </div>
  );
};

const Brand = ({ product: { brandName, rating, reviewCount } }: ICardPartProps) => {
  const t = useTranslations('productTile');
  const locale = useLocale();
  const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  return (
    <p className="product-tile-brand">
      <span className="product-tile-brand-name">{brandName}</span>
      {reviewCount > 0 && rating > 0 ? (
        <span
          role="img"
          className={`product-tile-rating${rating >= 4.5 ? ' is-top' : ''}`}
          aria-label={t('rating', { rating: String(rating), count: reviewCount })}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d={STAR} />
          </svg>
          <b aria-hidden="true">{rating.toLocaleString(locale, digits)}</b>
          <small aria-hidden="true">({reviewCount})</small>
        </span>
      ) : null}
    </p>
  );
};

const Availability = ({ product: { stock, sold, discountEndsAt, discountPercent } }: ICardPartProps) => {
  const t = useTranslations('productTile');
  const locale = useLocale();
  const countdown = useCountdown(discountPercent > 0 ? discountEndsAt : null);
  const isScarce = stock > 0 && stock <= SCARCE_FROM;
  return (
    <div className="product-tile-availability">
      <p className="tile-meta">
        <span>{t('sold', { count: compactCount(Math.max(0, sold), locale) })}</span>
        {stock <= 0 ? (
          <span className="tile-stock-status is-empty">
            <i className="status-dot is-empty" aria-hidden="true" />
            {t('outOfStock')}
          </span>
        ) : isScarce ? (
          <span className="tile-scarce">
            <i aria-hidden="true" />
            {t('left', { count: stock })}
          </span>
        ) : (
          <span>{t('inStock', { count: stock })}</span>
        )}
      </p>
      {countdown && countdown.leftMs < CLOCK_FROM_MS ? (
        <p className="tile-countdown">
          <PromoIcon name="clock" size={13} />
          <span className="tile-countdown-label">{t('endsIn')}</span>
          <strong>
            {countdown.days > 0 ? `${t('days', { count: countdown.days })} ` : ''}
            {countdown.clock}
          </strong>
        </p>
      ) : null}
    </div>
  );
};

/** The card of a product with its heart and the way into the bag; a sold-out one offers to tell when it is back. */
export const ShopProductCard = ({ product, isPriority = false }: IShopProductCardProps) => {
  const t = useTranslations('productTile');
  const isSoldOut = product.stock <= 0;
  return (
    <div className={`mu-product product-tile group flex flex-col ${isSoldOut ? 'is-out-of-stock is-soldout' : ''}`}>
      <Photo product={product} isPriority={isPriority} />
      <SaveButton product={product} />
      <div className="product-tile-body">
        <Tags product={product} />
        <Link href={product.href} className="product-tile-name">
          {product.name}
        </Link>
        <Brand product={product} />
        <div className="product-tile-pricing">
          <div className="product-tile-price">
            <PriceTag
              listPriceVnd={product.listPriceVnd}
              salePriceVnd={product.salePriceVnd}
              discountPercent={product.discountPercent}
              hasDiscountBadge={false}
              hasMemberPrice={product.isShopOwned}
            />
          </div>
          <Availability product={product} />
        </div>
        <div className="product-tile-footer">
          {isSoldOut ? (
            <RestockButton
              productId={Number(product.id)}
              returnTo={product.href}
              className="product-tile-alert-btn"
              hasShortLabel
            />
          ) : !product.isShopOwned ? (
            <Link href={product.href} className="product-tile-cart-btn">
              <span className="product-tile-cart-text">{t('askToOrder')}</span>
            </Link>
          ) : (
            <AddToBagButton
              product={{
                productId: Number(product.id),
                name: product.name,
                priceVnd: product.salePriceVnd,
                stock: product.stock,
              }}
            />
          )}
        </div>
        <WishlistError className="product-tile-saved-error" />
      </div>
    </div>
  );
};
