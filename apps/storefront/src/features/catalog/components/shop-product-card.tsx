'use client';

import { useCountdown } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { compactCount, PriceTag } from '@/components/product/price-tag';
import { ProductStage } from '@/components/product/product-stage';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useAddToBag } from '@/features/bag/hooks/use-add-to-bag';
import { RestockButton } from '@/features/saved/components/restock-button';
import { useWishlist } from '@/features/saved/components/saved-products';
import { Link } from '@/i18n/navigation';
import { SaveHeart } from './save-heart';
import { type IShopProductCardData, isFreeShipping, shortConditionLabel } from '../utils/product-card';
import '@/features/sales/styles/sales.css';
import '../styles/product-save.css';

const DAY_MS = 86_400_000;
/** A sale that ends later than this is not yet worth a clock. */
const CLOCK_FROM_MS = 3 * DAY_MS;
const SCARCE_FROM = 3;
const ADDED_FOR_MS = 1400;
const STAR = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L10 1.5z';

interface ICardPartProps {
  readonly product: IShopProductCardData;
}

const Photo = ({ product }: ICardPartProps) => {
  const t = useTranslations('catalog');
  const tTile = useTranslations('productTile');
  const { stock, discountPercent, salePriceVnd, listPriceVnd } = product;
  const isSale = discountPercent > 0 && salePriceVnd < listPriceVnd;
  const paidVnd = isSale ? salePriceVnd : listPriceVnd;
  return (
    <Link href={product.href} className="mu-product-photo overflow-hidden">
      <ProductStage
        src={product.imageUrl}
        alt={product.name}
        sizes="(min-width: 1440px) 320px, (min-width: 1024px) 28vw, (min-width: 640px) 33vw, 50vw"
        className="studio-card-stage"
      />
      <div className="product-tile-badges">
        <div className="tile-condition-badges">
          <span className={`tile-condition ${product.isNew ? 'is-new' : 'is-preowned'}`}>
            {product.isNew ? t('new') : product.conditionBadge}
          </span>
        </div>
        {stock <= 0 ? <span className="tile-soldout">{t('soldOut')}</span> : null}
        {stock > 0 && isSale ? <span className="tile-ribbon">-{discountPercent}%</span> : null}
      </div>
      {stock > 0 && product.isShopOwned && isFreeShipping(paidVnd) ? (
        <span className="tile-freeship">
          <PromoIcon name="truck" size={14} />
          {tTile('freeship')}
        </span>
      ) : null}
    </Link>
  );
};

const SaveButton = ({ product }: ICardPartProps) => {
  const t = useTranslations('commerceUX');
  const { isSaved, isBusy, toggle } = useWishlist();
  const productId = Number(product.id);
  const isOnList = isSaved(productId);
  return (
    <button
      type="button"
      className="product-tile-save"
      aria-pressed={isOnList}
      aria-label={t(isOnList ? 'unsaveProduct' : 'saveProduct', { name: product.name })}
      disabled={isBusy(productId)}
      onClick={() => void toggle(productId, product.name)}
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
      {stock <= 0 ? (
        <p className="tile-meta">
          <span className="tile-stock-status is-empty">
            <i className="status-dot is-empty" aria-hidden="true" />
            {t('outOfStock')}
          </span>
        </p>
      ) : null}
      {stock > 0 && (sold > 0 || isScarce) ? (
        <p className="tile-meta">
          {sold > 0 ? <span>{t('sold', { count: compactCount(sold, locale) })}</span> : null}
          {isScarce ? (
            <span className="tile-scarce">
              <i aria-hidden="true" />
              {t('left', { count: stock })}
            </span>
          ) : null}
        </p>
      ) : null}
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

const AddButton = ({ product }: ICardPartProps) => {
  const t = useTranslations('productTile');
  const add = useAddToBag();
  const [isAdded, setIsAdded] = useState(false);

  useEffect(() => {
    if (!isAdded) return undefined;
    const timer = setTimeout(() => {
      setIsAdded(false);
    }, ADDED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isAdded]);

  const addOne = (): void => {
    const { name, salePriceVnd: priceVnd, stock } = product;
    if (add({ productId: Number(product.id), name, priceVnd, stock })) setIsAdded(true);
  };

  return (
    <button
      type="button"
      className={`product-tile-cart-btn ${isAdded ? 'is-added' : ''}`}
      onClick={addOne}
      aria-label={t(isAdded ? 'addedLabel' : 'add')}
    >
      <span className="product-tile-cart-icon" aria-hidden="true">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={isAdded ? 2.5 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {isAdded ? (
            <path d="M20 6 9 17l-5-5" />
          ) : (
            <>
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </>
          )}
        </svg>
      </span>
      <span className="product-tile-cart-text">{t(isAdded ? 'added' : 'add')}</span>
    </button>
  );
};

/** The card of a product with its heart and the way into the bag; a sold-out one offers to tell when it is back. */
export const ShopProductCard = ({ product }: ICardPartProps) => {
  const isSoldOut = product.stock <= 0;
  return (
    <div className={`mu-product product-tile group flex flex-col ${isSoldOut ? 'is-out-of-stock is-soldout' : ''}`}>
      <Photo product={product} />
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
          ) : (
            <AddButton product={product} />
          )}
        </div>
      </div>
    </div>
  );
};
