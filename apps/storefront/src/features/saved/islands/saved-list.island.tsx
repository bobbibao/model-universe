'use client';

import { Button, EmptyState, Icon, Skeleton } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useBag } from '@/features/bag/use-bag';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { Notice } from '@/features/session/components/notice';
import type { Locale } from '@/i18n/config';
import { Link, useRouter } from '@/i18n/navigation';
import { toSavedCard } from '../saved-card';
import { type SavedProduct, useWishlist } from './saved-products.island';

const MoveToBagButton = ({ item }: { readonly item: SavedProduct }) => {
  const t = useTranslations('wishlist');
  const router = useRouter();
  const { notify } = useToast();
  const { items, isReady, add } = useBag();
  const { isBusy, remove } = useWishlist();
  const { productId, product } = item;
  const inBag = items.find((line) => line.productId === productId)?.quantity ?? 0;

  const move = async (): Promise<void> => {
    if (inBag >= product.stock) {
      notify({ title: t('allInBag'), description: product.name });
      return;
    }
    add({ productId, quantity: 1 });
    await remove(item);
    notify({
      tone: 'success',
      title: t('moved'),
      description: product.name,
      action: {
        label: t('viewBag'),
        onClick: () => {
          router.push('/cart');
        },
      },
    });
  };

  return (
    <Button type="button" size="sm" isFullWidth disabled={!isReady || isBusy(productId)} onClick={() => void move()}>
      <Icon name="bag" size={15} />
      {t('moveToBag')}
    </Button>
  );
};

/** What the customer saved, the latest first. */
export const SavedListIsland = ({ locale }: { readonly locale: Locale }) => {
  const t = useTranslations('wishlist');
  const { items, error, reload } = useWishlist();
  const problem = useShownProblem(error);

  return (
    <section aria-labelledby="saved-title" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="saved-title" className="text-title-sm font-semibold text-navy-950">
            {t('title')}
          </h2>
          <p className="mt-1 text-sm text-muted">{items ? t('count', { count: items.length }) : t('subtitle')}</p>
        </div>
        <Link href="/cua-hang" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand">
          {t('explore')}
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      {problem === undefined ? null : (
        <Notice tone="danger">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {t('retry')}
          </button>
        </Notice>
      )}
      {!items && problem === undefined ? (
        <div role="status" className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-80 rounded-panel" />
          <Skeleton className="h-80 rounded-panel" />
        </div>
      ) : null}
      {items?.length === 0 ? (
        <EmptyState
          iconName="heart"
          title={t('emptyTitle')}
          description={t('empty')}
          action={
            <Button asChild>
              <Link href="/cua-hang">{t('explore')}</Link>
            </Button>
          }
        />
      ) : null}
      {items && items.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {items.map((item) => (
            <ShopProductCardIsland
              key={item.id}
              locale={locale}
              product={toSavedCard(item)}
              {...(item.isAvailable
                ? item.product.stock > 0 && { footerAction: <MoveToBagButton item={item} /> }
                : {
                    footerAction: null,
                    labels: { soldOutBadge: t('unavailable'), outOfStockStatus: t('unavailable') },
                  })}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
};
