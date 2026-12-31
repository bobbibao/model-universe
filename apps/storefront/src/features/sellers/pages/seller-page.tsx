import { useTranslations } from 'next-intl';
import type { ProductList } from '@/features/catalog/utils/data';
import { ShopProductCard } from '@/features/catalog/components/shop-product-card';
import { toProductCardData } from '@/features/catalog/utils/product-card';
import { SellerPager } from '../components/seller-pager';
import type { Seller } from '../utils/data';

export interface ISellerPageProps {
  readonly seller: Seller;
  readonly products: ProductList;
}

/** What a partner sells in the shop. The server shows a seller only once the shop has verified them. */
export const SellerPage = ({ seller, products: { items, page, perPage, total } }: ISellerPageProps) => {
  const t = useTranslations('sellerStore');

  return (
    <section className="mu-wrap mu-section">
      <p className="mu-eyebrow">MARKETPLACE</p>
      <h1 className="mu-heading break-words">{seller.displayName}</h1>
      <div className="mu-panel mt-6 space-y-3 p-5">
        <p className="font-semibold">{t('verified')}</p>
        <p className="mu-note">{t('verificationNote')}</p>
        <p className="mu-note">{t('separateSeller')}</p>
      </div>
      <h2 className="mt-8 text-2xl font-bold">{t('listings', { count: total })}</h2>
      {items.length === 0 ? (
        <p className="mu-note mt-4">{t(total > 0 ? 'pageOutOfRange' : 'empty')}</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
          {items.map((product) => (
            <ShopProductCard key={product.id} product={toProductCardData(product)} />
          ))}
        </div>
      )}
      {total > perPage || page > 1 ? (
        <SellerPager sellerId={seller.id} page={page} perPage={perPage} total={total} />
      ) : null}
    </section>
  );
};
