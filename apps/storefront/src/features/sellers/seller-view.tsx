'use client';

import { Breadcrumb, EmptyState, Pagination } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { ProductGrid } from '@/features/catalog/components/product-grid';
import type { ProductList } from '@/features/catalog/data';
import { type Locale, localizePath } from '@/i18n/config';
import { useRouter } from '@/i18n/navigation';

export interface ISellerViewProps {
  readonly locale: Locale;
  readonly sellerId: number;
  readonly products: ProductList;
}

/** What a partner sells in the shop. */
export const SellerView = ({ locale, sellerId, products: { items, page, perPage, total } }: ISellerViewProps) => {
  const t = useTranslations('seller');
  const tCatalog = useTranslations('catalog');
  const tCrumb = useTranslations('crumbs');
  const router = useRouter();
  const path = `/sellers/${String(sellerId)}`;

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[
          { label: tCrumb('home'), href: localizePath(locale, '/') },
          { label: tCrumb('store'), href: localizePath(locale, '/cua-hang') },
          { label: t('title') },
        ]}
        className="mb-4"
      />
      <header className="mb-6 max-w-3xl">
        <h1 className="text-title-lg font-semibold text-navy-950">{t('title')}</h1>
        {/* Only goods of sellers the shop has verified are public; about an empty address nobody knows. */}
        {total === 0 ? null : (
          <>
            <p className="mt-3 leading-7 text-ink">{t('verified')}</p>
            <p className="mt-1 text-sm leading-6 text-muted">{t('verificationNote')}</p>
            <p className="mt-1 text-sm leading-6 text-muted">{t('separate')}</p>
          </>
        )}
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
