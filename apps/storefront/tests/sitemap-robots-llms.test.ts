import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getLlmsTxt } from '@/app/llms.txt/route';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { getPublicCategories, getPublicProducts } from '@/features/catalog/data';
import { GUIDES } from '@/features/guides/data';

describe('sitemap, robots, manifest, and llms.txt', () => {
  beforeEach(() => {
    vi.stubEnv('SHOP_PUBLIC_URL', 'https://modeluniverse.vn');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('lists every public page, guide, category, and canonical product with vi/en alternates', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://modeluniverse.vn/vi');
    expect(urls).toContain('https://modeluniverse.vn/vi/cua-hang');
    expect(urls).toContain('https://modeluniverse.vn/vi/services');
    expect(urls).toContain('https://modeluniverse.vn/vi/services/sell');
    expect(urls).toContain('https://modeluniverse.vn/vi/services/trade');
    expect(urls).toContain('https://modeluniverse.vn/vi/services/pawn');
    expect(urls).toContain('https://modeluniverse.vn/vi/services/loyalty');
    expect(urls).toContain('https://modeluniverse.vn/vi/services/partner');
    expect(urls).toContain('https://modeluniverse.vn/vi/uu-dai');
    expect(urls).toContain('https://modeluniverse.vn/vi/contact');
    expect(urls).toContain('https://modeluniverse.vn/vi/about');
    expect(urls).toContain('https://modeluniverse.vn/vi/huong-dan');
    expect(urls).not.toContain('https://modeluniverse.vn/vi/assistant');

    for (const guide of GUIDES) {
      expect(urls).toContain(`https://modeluniverse.vn/vi/huong-dan/${guide.slug}`);
    }
    for (const category of getPublicCategories()) {
      expect(urls).toContain(`https://modeluniverse.vn/vi/cua-hang/${category.slug}`);
    }
    for (const product of getPublicProducts()) {
      expect(urls).toContain(`https://modeluniverse.vn/vi/san-pham/${product.slug}`);
    }
    for (const entry of entries) {
      expect(entry.alternates?.languages).toEqual({
        vi: entry.url,
        en: entry.url.replace('/vi', '/en'),
      });
    }
  });

  it('publishes robots.txt with sitemap and private disallows', () => {
    const config = robots();
    expect(config.sitemap).toBe('https://modeluniverse.vn/sitemap.xml');
    const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(firstRule?.disallow).toEqual(
      expect.arrayContaining(['/api/', '/*/admin', '/*/admin/*', '/*/cart', '/*/reservations']),
    );
  });

  it('publishes a web app manifest pointing at /vi', () => {
    const data = manifest();
    expect(data.start_url).toBe('/vi');
    expect(data.name).toContain('Model Universe');
    expect(data.icons?.length).toBeGreaterThanOrEqual(2);
  });

  it('serves llms.txt with shop facts, guides, and public categories', async () => {
    const response = getLlmsTxt();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const body = await response.text();
    expect(body).toContain('# Model Universe (Vũ Trụ Mô Hình)');
    expect(body).toContain('https://modeluniverse.vn/vi/cua-hang');
    expect(body).toContain('https://modeluniverse.vn/vi/services/sell');
    expect(body).toContain('https://modeluniverse.vn/vi/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg');
    expect(body).not.toContain('/assistant');
  });
});
