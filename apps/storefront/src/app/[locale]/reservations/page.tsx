import { notFound } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { getPublicProduct } from '@/features/catalog/data';
import { HoldDetailIsland } from '@/features/holds/islands/hold-detail.island';
import { HoldListIsland } from '@/features/holds/islands/hold-list.island';
import { HoldRequestIsland } from '@/features/holds/islands/hold-request.island';
import { isLocale } from '@/i18n/config';
import { idParam, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IReservationsPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('holds');

/** Emails and notices of the shop link to one hold with `?hold=`; a product asks for one with `?product=`. */
export default async function ReservationsPage({ params, searchParams }: IReservationsPageProps) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const holdId = idParam(search.hold);
  const productId = idParam(search.product);
  const product = holdId === null && productId !== null ? await getPublicProduct(String(productId)) : null;
  // Its page may show another condition of the same model first.
  const unit = product?.products.find(({ id }) => id === productId);
  if (productId !== null && holdId === null && !unit) notFound();

  return (
    <AccountPageView locale={locale} namespaces={['checkout', 'holds', 'payment', 'requests']}>
      {product && unit ? (
        <HoldRequestIsland
          key={unit.id}
          product={{ id: unit.id, slug: product.slug, name: unit.name, imageUrl: unit.imageUrl, stock: unit.stock }}
          quantity={idParam(search.quantity) ?? 1}
        />
      ) : null}
      {holdId === null ? null : <HoldDetailIsland key={holdId} holdId={holdId} />}
      {holdId === null && !unit ? <HoldListIsland /> : null}
    </AccountPageView>
  );
}
