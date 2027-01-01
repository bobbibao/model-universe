import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getLlmsTxt } from '@/app/llms.txt/route';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import { GET as getSitemapIndex } from '@/app/sitemap.xml/route';
import { GET as getSitemapFile } from '@/app/sitemaps/[file]/route';
import { GUIDES } from '@/features/guides/utils/data';
import { SITEMAP_KINDS, sitemapXml, type SitemapKind } from '@/seo/sitemap';
import { productOf, stubShopApi, stubShopApiFailure } from './fake-shop-api';

const getSitemap = (file: string): Promise<Response> =>
  getSitemapFile(new Request(`https://modeluniverse.vn/sitemaps/${file}`), { params: Promise.resolve({ file }) });
const sitemapOf = async (kind: SitemapKind) => {
  const xml = await (await getSitemap(`${kind}.xml`)).text();
  return { xml, pages: [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, page]) => page ?? '') };
};

describe('sitemap, robots, manifest, and llms.txt', () => {
  beforeEach(() => {
    vi.stubEnv('SHOP_PUBLIC_URL', 'https://modeluniverse.vn');
    stubShopApi();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('names a sitemap for each kind of page, with its newest change', async () => {
    const answer = await getSitemapIndex();
    expect(answer.headers.get('content-type')).toContain('application/xml');
    const xml = await answer.text();
    expect(xml).toContain('<sitemapindex');
    for (const kind of SITEMAP_KINDS) expect(xml).toContain(`<loc>https://modeluniverse.vn/sitemaps/${kind}.xml</loc>`);
    expect(xml).toContain('/sitemaps/products.xml</loc><lastmod>2026-12-20T02:00:00.000Z</lastmod>');
    expect(xml).toContain('/sitemaps/guides.xml</loc><lastmod>2026-11-14</lastmod>');
  });

  it('lists the public pages, in both languages', async () => {
    const { pages, xml } = await sitemapOf('pages');
    const paths = ['', '/cua-hang', '/huong-dan', '/services', '/services/sell', '/services/trade', '/services/pawn'];
    for (const path of [...paths, '/services/loyalty', '/services/partner', '/uu-dai', '/contact', '/about'])
      for (const locale of ['vi', 'en']) expect(pages).toContain(`https://modeluniverse.vn/${locale}${path}`);
    expect(pages).not.toContain('https://modeluniverse.vn/vi/assistant');
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://modeluniverse.vn/vi/contact"/>',
    );
    // Nobody knows when this page changed, so it says nothing of it.
    expect(xml).toContain('<loc>https://modeluniverse.vn/vi/contact</loc><xhtml:link');
  });

  it('lists the guides and the categories with their dates', async () => {
    const guides = await sitemapOf('guides');
    for (const { slug, updated } of GUIDES)
      expect(guides.xml).toContain(
        `<loc>https://modeluniverse.vn/vi/huong-dan/${slug}</loc><lastmod>${updated}</lastmod>`,
      );
    const categories = await sitemapOf('categories');
    expect(categories.pages).toEqual([
      'https://modeluniverse.vn/vi/cua-hang/mo-hinh-gunpla',
      'https://modeluniverse.vn/en/cua-hang/mo-hinh-gunpla',
    ]);
    expect(categories.xml).toContain('<lastmod>2026-12-20T02:00:00.000Z</lastmod>');
  });

  it('gives a model in all its conditions one address, the newest date and its pictures', async () => {
    const { pages, xml } = await sitemapOf('products');
    expect(pages.filter((page) => page.includes('/vi/'))).toEqual([
      'https://modeluniverse.vn/vi/san-pham/mg-rx-78-2-new',
      'https://modeluniverse.vn/vi/san-pham/motor-nuclear-ao-bing',
    ]);
    expect(xml).toContain('mg-rx-78-2-new</loc><lastmod>2026-12-20T02:00:00.000Z</lastmod>');
    expect(xml).toContain('<image:loc>https://modeluniverse.vn/uploads/rx-78.webp</image:loc>');
  });

  it('lists every loose part at its own address', async () => {
    const { pages, xml } = await sitemapOf('parts');
    expect(pages).toEqual([
      'https://modeluniverse.vn/vi/do-le/kiem-destiny',
      'https://modeluniverse.vn/en/do-le/kiem-destiny',
    ]);
    expect(xml).toContain('<image:loc>https://modeluniverse.vn/uploads/kiem.webp</image:loc>');
    expect((await sitemapOf('pages')).pages).toContain('https://modeluniverse.vn/vi/do-le');
  });

  it('lists the other pages while the catalog cannot be read, and lets search engines ask for it again', async () => {
    stubShopApiFailure();
    expect((await sitemapOf('pages')).pages).toContain('https://modeluniverse.vn/vi/cua-hang');
    expect((await getSitemapIndex()).status).toBe(200);
    expect((await getSitemap('products.xml')).status).toBe(503);
    expect((await getSitemap('orders.xml')).status).toBe(404);
  });

  it('publishes robots.txt with sitemap and private disallows', () => {
    const config = robots();
    expect(config.sitemap).toBe('https://modeluniverse.vn/sitemap.xml');
    const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(firstRule?.disallow).toEqual(
      expect.arrayContaining([
        '/api/',
        '/*/admin',
        '/*/admin/*',
        '/*/cart',
        '/*/reservations',
        '/*/services/reserve',
        '/*/partner',
        '/*/partner/*',
      ]),
    );
    expect(firstRule?.disallow).not.toContain('/*/services/partner');
  });

  it('drops blank slugs and normalizes product image URLs in sitemaps', async () => {
    const broken = productOf({ id: 99, slug: '   ', imageUrl: '/uploads/x.webp' });
    const blankImage = productOf({ id: 100, slug: 'valid-kit', imageUrl: '   ' });
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ items: [broken, blankImage], page: 1, perPage: 100, total: 2 })),
    );
    const { pages, xml } = await sitemapOf('products');
    expect(pages).toEqual([
      'https://modeluniverse.vn/vi/san-pham/valid-kit',
      'https://modeluniverse.vn/en/san-pham/valid-kit',
    ]);
    expect(xml).not.toContain('<image:loc>');
    expect(
      sitemapXml('https://modeluniverse.vn', [{ path: '/san-pham/valid-kit', images: ['uploads/a.webp'] }]),
    ).toContain('<image:loc>https://modeluniverse.vn/uploads/a.webp</image:loc>');
  });

  it('publishes a web app manifest pointing at /vi', () => {
    const data = manifest();
    expect(data.start_url).toBe('/vi');
    expect(data.name).toContain('Model Universe');
    expect(data.icons?.length).toBeGreaterThanOrEqual(2);
  });

  it('serves llms.txt with shop facts, guides, and public categories', async () => {
    const response = await getLlmsTxt();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const body = await response.text();
    expect(body).toContain('# Model Universe (Vũ Trụ Mô Hình)');
    expect(body).toContain('https://modeluniverse.vn/vi/cua-hang');
    expect(body).toContain('https://modeluniverse.vn/vi/services/sell');
    expect(body).toContain('https://modeluniverse.vn/vi/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg');
    expect(body).toContain('https://modeluniverse.vn/vi/cua-hang/mo-hinh-gunpla');
    expect(body).toContain('trong 24 giờ sau khi nhận');
    expect(body).toContain('within 24 hours after delivery');
    expect(body).not.toContain('/assistant');
  });

  it('names the assistant once it answers customers', async () => {
    vi.stubEnv('SHOP_HAS_ASSISTANT', 'true');
    expect((await sitemapOf('pages')).pages).toContain('https://modeluniverse.vn/vi/assistant');
    expect(await (await getLlmsTxt()).text()).toContain('https://modeluniverse.vn/vi/assistant');
  });
});
