'use client';

import { useTranslations } from 'next-intl';
import type { ProductList } from '@/features/catalog/data';
import { ShopProductCardIsland } from '@/features/catalog/islands/shop-product-card.island';
import { toProductCardData } from '@/features/catalog/product-card';
import { useRouter } from '@/i18n/navigation';
import type { Seller } from './data';

export interface ISellerViewProps {
  readonly seller: Seller;
  readonly products: ProductList;
}

/** What a partner sells in the shop. The server shows a seller only once the shop has verified them. */
export const SellerView = ({ seller, products: { items, page, perPage, total } }: ISellerViewProps) => {
  const t = useTranslations('sellerStore');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const pageButton = (target: number, label: string, isDisabled: boolean) => (
    <button
      type="button"
      className="mu-button mu-button-secondary"
      disabled={isDisabled}
      onClick={() => {
        router.push(`/sellers/${String(seller.id)}${target > 1 ? `?page=${String(target)}` : ''}`, { scroll: false });
      }}
    >
      {label}
    </button>
  );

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
        <p className="mu-note">{t('empty')}</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
          {items.map((product) => (
            <ShopProductCardIsland key={product.id} product={toProductCardData(product)} />
          ))}
        </div>
      )}
      {total > perPage ? (
        <div className="mt-6 flex gap-3">
          {pageButton(page - 1, tCommon('previous'), page <= 1)}
          {pageButton(page + 1, tCommon('next'), page * perPage >= total)}
        </div>
      ) : null}
    </section>
  );
};
