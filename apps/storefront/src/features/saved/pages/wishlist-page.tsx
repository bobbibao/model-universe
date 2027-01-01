'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { LineIcon } from '@/components/icons/line-icon';
import { PriceTag } from '@/components/product/price-tag';
import { ProductImage } from '@/components/product/product-image';
import { WorkspaceHeader } from '@/components/layout/workspace-header';
import { useAddToBag } from '@/features/bag/hooks/use-add-to-bag';
import { useSession } from '@/features/session/components/session-provider';
import { signInPath } from '@/features/session/utils/return-path';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { Link, useRouter } from '@/i18n/navigation';
import { RestockButton } from '../components/restock-button';
import { type SavedProduct, useWishlist } from '../components/saved-products';

const PLACEHOLDERS = 8;

const ExploreLink = ({ className }: { readonly className: string }) => {
  const t = useTranslations('wishlist');
  return (
    <Link href="/cua-hang" className={className}>
      {t('explore')}
      <LineIcon name="arrow" size={16} />
    </Link>
  );
};

const Loading = () => {
  const t = useTranslations('common');
  return (
    <div className="wishlist-grid" aria-busy="true" aria-label={t('loading')}>
      {Array.from({ length: PLACEHOLDERS }, (_, index) => (
        <div key={index} className="catalog-product-skeleton" aria-hidden="true">
          <div className="catalog-skeleton-photo" />
          <div className="catalog-skeleton-copy">
            <span />
            <span />
            <span />
          </div>
        </div>
      ))}
    </div>
  );
};

const BuyButton = ({ item }: { readonly item: SavedProduct }) => {
  const t = useTranslations('wishlist');
  const tCommon = useTranslations('common');
  const addToBag = useAddToBag();
  const { isBusy, remove } = useWishlist();
  const { productId, product, isAvailable } = item;
  const { name, salePriceVnd: priceVnd, stock } = product;
  if (isAvailable && stock <= 0)
    return (
      <RestockButton
        productId={productId}
        returnTo={`/shop/product/${String(productId)}`}
        className="mu-button wishlist-move"
      />
    );
  if (isAvailable && product.partnerId !== null)
    return (
      <Link href={`/shop/product/${String(productId)}`} className="mu-button wishlist-move">
        {t('askToOrder')}
      </Link>
    );
  return (
    <button
      type="button"
      className="mu-button wishlist-move"
      disabled={isBusy(productId) || !isAvailable}
      onClick={() => {
        if (addToBag({ productId, name, priceVnd, stock })) void remove(item);
      }}
    >
      <LineIcon name="bag" size={17} />
      {isBusy(productId) ? tCommon('processing') : t('moveToBag')}
    </button>
  );
};

const SavedCard = ({ item }: { readonly item: SavedProduct }) => {
  const t = useTranslations('wishlist');
  const { isBusy, remove } = useWishlist();
  const { productId, product, isAvailable } = item;
  const { name, brandName, imageUrl, stock } = product;
  const href = `/shop/product/${String(productId)}`;
  const photo = (sizes: string): ReactNode => (
    <ProductImage src={imageUrl} alt={name} className="object-contain" sizes={sizes} />
  );
  return (
    <article className={`wishlist-card ${isAvailable ? '' : 'is-unavailable'}`}>
      <div className="wishlist-photo">
        {isAvailable ? (
          <Link href={href} aria-label={name}>
            {photo('(min-width: 1024px) 280px, 45vw')}
          </Link>
        ) : (
          photo('280px')
        )}
        <button
          type="button"
          className="wishlist-remove"
          aria-label={t('removeNamed', { name })}
          disabled={isBusy(productId)}
          onClick={() => void remove(item)}
        >
          <LineIcon name="close" size={18} />
        </button>
        {!isAvailable || stock <= 0 ? (
          <span className="wishlist-availability">{t(isAvailable ? 'soldOut' : 'unavailable')}</span>
        ) : null}
      </div>
      <div className="wishlist-card-body">
        <p className="wishlist-brand">{brandName}</p>
        <h2>{isAvailable ? <Link href={href}>{name}</Link> : name}</h2>
        <div className="wishlist-price">
          <PriceTag {...product} hasMemberPrice={product.partnerId === null} />
        </div>
        <BuyButton item={item} />
      </div>
    </article>
  );
};

const Body = () => {
  const t = useTranslations('wishlist');
  const tCommon = useTranslations('common');
  const refusalText = useRefusalText('saved.refusals');
  const { status, error: sessionError, refresh } = useSession();
  const { items, error, errorText, isLoading, reload } = useWishlist();
  if (status === 'failed')
    return (
      <div role="alert">
        <EmptyState icon="heart" title={tCommon('error')} description={refusalText(sessionError)}>
          <button type="button" className="mu-button" onClick={() => void refresh()}>
            {tCommon('retry')}
          </button>
        </EmptyState>
      </div>
    );
  if (!items && error === undefined) return <Loading />;
  if (!items)
    return (
      <div role="alert">
        <EmptyState icon="heart" title={tCommon('error')} description={errorText ?? t('loadFailed')}>
          <button type="button" className="mu-button" disabled={isLoading} onClick={() => void reload()}>
            {isLoading ? tCommon('loading') : tCommon('retry')}
          </button>
        </EmptyState>
      </div>
    );
  if (items.length === 0)
    return (
      <EmptyState icon="heart" title={t('emptyTitle')} description={t('empty')}>
        <ExploreLink className="mu-button" />
      </EmptyState>
    );
  return (
    <div className="wishlist-grid">
      {items.map((item) => (
        <SavedCard key={item.id} item={item} />
      ))}
    </div>
  );
};

/** What the customer saved, the latest first. A guest signs in and comes back. */
export const WishlistPage = () => {
  const t = useTranslations('wishlist');
  const router = useRouter();
  const { status } = useSession();
  const { items } = useWishlist();

  useEffect(() => {
    if (status === 'guest') router.replace(signInPath('/wishlist'));
  }, [status, router]);

  return (
    <section className="mu-wrap store-workspace wishlist-workspace">
      <WorkspaceHeader
        title={t('title')}
        icon="heart"
        description={items ? t('count', { count: items.length }) : t('subtitle')}
        actions={<ExploreLink className="store-text-link" />}
      />
      <Body />
    </section>
  );
};
