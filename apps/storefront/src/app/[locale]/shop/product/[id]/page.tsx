import { notFound, permanentRedirect } from 'next/navigation';
import { getPublicProduct } from '@/features/catalog/utils/data';
import { getPart } from '@/features/parts/utils/data';
import { partPath } from '@/features/parts/utils/search';
import { isLocale, localizePath } from '@/i18n/config';
import { unitPath } from '@/lib/shop/product-path';
import { canonicalOption } from '@/seo/metadata';

interface IOldProductPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
}

/** For whoever knows only the id: the bag, orders, and links in old emails and notices. */
export default async function Page({ params }: IOldProductPageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const page = await getPublicProduct(id);
  if (!page) {
    const part = await getPart(id);
    if (!part) notFound();
    permanentRedirect(localizePath(locale, partPath(part.slug)));
  }
  const unit = page.products.find((product) => String(product.id) === id) ?? page;
  permanentRedirect(localizePath(locale, unitPath(canonicalOption([page, ...page.products]), unit.id)));
}
