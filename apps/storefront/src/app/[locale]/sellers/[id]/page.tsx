import { notFound } from 'next/navigation';
import { listProducts } from '@/features/catalog/data';
import { SellerView } from '@/features/sellers/seller-view';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { idParam, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

const PER_PAGE = 12;

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ISellerPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('seller');

export default async function SellerPage({ params, searchParams }: ISellerPageProps) {
  const [{ locale, id }, search] = await Promise.all([params, searchParams]);
  const sellerId = idParam(id);
  if (!isLocale(locale) || sellerId === null) notFound();
  const products = await listProducts({ partnerId: sellerId, page: idParam(search.page) ?? 1, perPage: PER_PAGE });

  return (
    <PageTexts locale={locale} namespaces={['seller']}>
      <SellerView locale={locale} sellerId={sellerId} products={products} />
    </PageTexts>
  );
}
