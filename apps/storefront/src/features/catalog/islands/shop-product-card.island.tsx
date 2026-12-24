'use client';

import { type IProductCardLinkProps, type IProductCardProps, ProductCard, useToast } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useBag } from '@/features/bag/use-bag';
import { trackAdd } from '@/features/consent/tracking';
import { RestockButtonIsland } from '@/features/saved/islands/restock-button.island';
import { useWishlist } from '@/features/saved/islands/saved-products.island';
import { Link, useRouter } from '@/i18n/navigation';
import type { IShopProductCardData } from '../product-card';

const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
  <Link href={href} className={className} aria-label={ariaLabel}>
    {children}
  </Link>
);

interface IShopProductCardIslandProps extends Omit<
  IProductCardProps,
  'isSaveBusy' | 'isSaved' | 'product' | 'renderLink'
> {
  readonly product: IShopProductCardData;
}

/** The card of a product with its heart and the way into the bag; a sold-out one offers to tell when it is back. */
export const ShopProductCardIsland = (props: IShopProductCardIslandProps) => {
  const { product } = props;
  const t = useTranslations('product');
  const router = useRouter();
  const { notify } = useToast();
  const { items, add } = useBag();
  const productId = Number(product.id);
  const { isSaved, isBusy, toggle } = useWishlist();
  const inBag = items.find((item) => item.productId === productId)?.quantity ?? 0;

  const addOne = (): boolean => {
    if (inBag >= (product.stock ?? 0)) {
      notify({ tone: 'info', title: t('allInBag', { count: inBag }), description: product.name });
      return false;
    }
    add({ productId, quantity: 1 });
    trackAdd({ id: productId, name: product.name, priceVnd: product.salePriceVnd ?? product.priceVnd, quantity: 1 });
    notify({
      tone: 'success',
      title: t('addedToBag'),
      description: product.name,
      action: {
        label: t('viewBag'),
        onClick: () => {
          router.push('/cart');
        },
      },
    });
    return true;
  };

  return (
    <ProductCard
      renderLink={renderCardLink}
      isSaved={isSaved(productId)}
      isSaveBusy={isBusy(productId)}
      onToggleSave={() => void toggle(productId, product.name)}
      onAddToCart={product.isShopOwned ? addOne : undefined}
      footerAction={
        product.isSoldOut ? <RestockButtonIsland productId={productId} name={product.name} isOnCard /> : undefined
      }
      {...props}
    />
  );
};
