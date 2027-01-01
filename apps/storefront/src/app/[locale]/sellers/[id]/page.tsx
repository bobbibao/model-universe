import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { listProducts } from '@/features/catalog/utils/data';
import { getSeller } from '@/features/sellers/utils/data';
import { SellerPage } from '@/features/sellers/pages/seller-page';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/shop/env';
import { idParam, type PageSearchParams } from '@/lib/utils/search-params';
import { pageMetadata } from '@/seo/metadata';

const PER_PAGE = 12;

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ISellerPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export async function generateMetadata({ params }: Pick<ISellerPageProps, 'params'>): Promise<Metadata> {
  const { locale, id } = await params;
  const sellerId = idParam(id);
  if (!isLocale(locale) || sellerId === null) notFound();
  const seller = await getSeller(sellerId);
  if (!seller) notFound();
  const label = textsFor(locale, 'privatePages')('seller');
  const verified = textsFor(locale, 'sellerStore')('verified');
  return {
    ...pageMetadata(getSiteUrl(), {
      locale,
      path: `/sellers/${String(seller.id)}`,
      title: `${seller.displayName} – ${label}`,
      description: `${seller.displayName}: ${verified}.`,
    }),
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params, searchParams }: ISellerPageProps) {
  const [{ locale, id }, search] = await Promise.all([params, searchParams]);
  const sellerId = idParam(id);
  if (!isLocale(locale) || sellerId === null) notFound();
  const [seller, products] = await Promise.all([
    getSeller(sellerId),
    listProducts({ partnerId: sellerId, page: idParam(search.page) ?? 1, perPage: PER_PAGE }),
  ]);
  if (!seller) notFound();

  return (
    <PageTexts locale={locale} namespaces={['sellerStore']}>
      <SellerPage seller={seller} products={products} />
    </PageTexts>
  );
}
