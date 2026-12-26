import { getSiteUrl } from '@/lib/shop/env';
import { sitemapIndexXml } from '@/seo/sitemap';

/** The catalog changes all the time. */
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  return new Response(await sitemapIndexXml(getSiteUrl()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
