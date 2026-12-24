'use client';

import { type IProductCardLinkProps, type IProductCardProps, ProductCard } from '@mu/ui';
import { RestockButtonIsland } from '@/features/saved/islands/restock-button.island';
import { useWishlist } from '@/features/saved/islands/saved-products.island';
import { Link } from '@/i18n/navigation';

const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
  <Link href={href} className={className} aria-label={ariaLabel}>
    {children}
  </Link>
);

/** The card of a product with its heart; a sold-out one offers to tell when it is back. */
export const ShopProductCardIsland = (props: Omit<IProductCardProps, 'isSaveBusy' | 'isSaved' | 'renderLink'>) => {
  const { product } = props;
  const productId = Number(product.id);
  const { isSaved, isBusy, toggle } = useWishlist();

  return (
    <ProductCard
      renderLink={renderCardLink}
      isSaved={isSaved(productId)}
      isSaveBusy={isBusy(productId)}
      onToggleSave={() => void toggle(productId, product.name)}
      footerAction={
        product.isSoldOut ? <RestockButtonIsland productId={productId} name={product.name} isOnCard /> : undefined
      }
      {...props}
    />
  );
};
