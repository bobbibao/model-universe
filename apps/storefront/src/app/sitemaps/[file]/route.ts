import { getSiteUrl } from '@/lib/shop/env';
import { listSitemap, SITEMAP_KINDS, sitemapXml } from '@/seo/sitemap';

export const dynamic = 'force-dynamic';

interface ISitemapContext {
  readonly params: Promise<{ readonly file: string }>;
}

/** `/sitemaps/products.xml` and the other kinds. */
export async function GET(_request: Request, { params }: ISitemapContext): Promise<Response> {
  const { file } = await params;
  const kind = SITEMAP_KINDS.find((name) => file === `${name}.xml`);
  if (!kind) return new Response(null, { status: 404 });
  try {
    return new Response(sitemapXml(getSiteUrl(), await listSitemap(kind)), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  } catch {
    // An empty list would say that these pages are gone; a search engine asks again after this.
    return new Response(null, { status: 503, headers: { 'Retry-After': '600' } });
  }
}
