'use client';

import { Breadcrumb, EmptyState, Icon, Pagination } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { ProductGrid } from '@/features/catalog/components/product-grid';
import type { ProductList } from '@/features/catalog/data';
import { type Locale, localizePath } from '@/i18n/config';
import { useRouter } from '@/i18n/navigation';
import type { Seller } from './data';

export interface ISellerViewProps {
  readonly locale: Locale;
  readonly seller: Seller;
  readonly products: ProductList;
}

/** What a partner sells in the shop. */
export const SellerView = ({ locale, seller, products: { items, page, perPage, total } }: ISellerViewProps) => {
  const t = useTranslations('seller');
  const tCatalog = useTranslations('catalog');
  const tCrumb = useTranslations('crumbs');
  const router = useRouter();
  const path = `/sellers/${String(seller.id)}`;

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[
          { label: tCrumb('home'), href: localizePath(locale, '/') },
          { label: tCrumb('store'), href: localizePath(locale, '/cua-hang') },
          { label: seller.displayName },
        ]}
        className="mb-4"
      />
      <header className="mb-6 max-w-3xl">
        <p className="text-xs font-semibold tracking-wider text-brand uppercase">{t('title')}</p>
        <h1 className="mt-2 text-title-lg font-semibold wrap-anywhere text-navy-950">{seller.displayName}</h1>
        {/* The server shows a seller only once the shop has verified them. */}
        <p className="mt-3 flex items-start gap-2 leading-7 text-ink">
          <Icon name="shield" size={18} className="mt-1.5 shrink-0 text-brand" />
          {t('verified')}
        </p>
        <p className="mt-1 text-sm leading-6 text-muted">{t('verificationNote')}</p>
        <p className="mt-1 text-sm leading-6 text-muted">{t('separate')}</p>
      </header>
      {total === 0 ? (
        <EmptyState iconName="box" title={t('empty')} />
      ) : (
        <>
          <h2 className="mb-4 text-title-sm font-semibold text-navy-950">{t('listings', { count: total })}</h2>
          <ProductGrid locale={locale} products={items} />
        </>
      )}
      {total > perPage ? (
        <Pagination
          className="mt-8"
          page={page}
          totalPages={Math.ceil(total / perPage)}
          onPageChange={(next) => {
            router.push(next > 1 ? `${path}?page=${String(next)}` : path);
          }}
          labels={{
            navigationLabel: tCatalog('pages'),
            previousLabel: tCatalog('previousPage'),
            nextLabel: tCatalog('nextPage'),
            pageLabel: (target) => tCatalog('page', { target }),
          }}
        />
      ) : null}
    </div>
  );
};
