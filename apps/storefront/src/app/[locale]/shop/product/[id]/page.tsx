import { notFound, permanentRedirect } from 'next/navigation';
import { getPublicProduct } from '@/features/catalog/utils/data';
import { isLocale, localizePath } from '@/i18n/config';
import { unitPath } from '@/lib/shop/product-path';
import { canonicalOption } from '@/seo/metadata';

interface IOldProductPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
}

/** Links of the time before the names of the models were in the address, also in old emails and notices. */
export default async function Page({ params }: IOldProductPageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const page = await getPublicProduct(id);
  if (!page) notFound();
  const unit = page.products.find((product) => String(product.id) === id) ?? page;
  permanentRedirect(localizePath(locale, unitPath(canonicalOption([page, ...page.products]), unit.id)));
}
