import { getStorefrontEnv } from '@/lib/shop/env';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JsonLdScript } from '@/seo/json-ld-script';
import { describe, expect, it } from 'vitest';
import { breadcrumbSchema, jsonLd } from '@/seo/json-ld';
import {
  buildRootMetadata,
  canonicalOption,
  categoryKitName,
  pageMetadata,
  privatePageMetadata,
  productConditionLabel,
  productSeoDescription,
  productSeoTitle,
  SEARCH_DESCRIPTION_CHARS,
  searchDescription,
  shippingOfferText,
  sitemapXmlUrl,
  successorSlug,
} from '@/seo/metadata';

const base = 'https://modeluniverse.vn';
const kit = { name: 'MNP-XH03 - Ao Bing', brandName: 'Motor Nuclear', scale: '1/100', condition: 'preowned' };

describe('storefront SEO', () => {
  it('gives each JSON-LD script its own top-level context', () => {
    const crumbs = breadcrumbSchema(base, 'vi', [['Đồ lẻ', '/do-le']]);
    const page = { '@context': 'https://schema.org', '@type': 'WebPage', name: '</script>' };
    for (const data of [[crumbs], [page, crumbs]]) {
      const html = renderToStaticMarkup(createElement(JsonLdScript, { data }));
      const document = new DOMParser().parseFromString(html, 'text/html');
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      expect(Array.from(scripts, (script): unknown => JSON.parse(script.textContent))).toEqual(data);
    }
  });

  it('states only the condition a listing has, never a default percentage', () => {
    expect(productConditionLabel(kit, 'vi')).toBe('2hand');
    expect(productConditionLabel({ ...kit, conditionPercent: 95, assemblyState: 'unassembled' }, 'vi')).toBe(
      '2hand 95%, chưa ráp',
    );
    expect(productConditionLabel({ ...kit, condition: 'incomplete', assemblyState: 'assembled' }, 'en')).toBe(
      'Pre-owned, built, missing parts',
    );
    expect(productConditionLabel({ ...kit, condition: 'new', assemblyState: 'unassembled' }, 'vi')).toBe('New');
  });

  it('builds product titles in the words shoppers search without repeating the name', () => {
    expect(productSeoTitle(kit, 'vi')).toBe('Mô hình MNP-XH03 - Ao Bing 1/100 – Motor Nuclear 2hand');
    expect(
      productSeoTitle({ ...kit, name: 'Mô hình lắp ráp 1/100 Tần Thủy Hoàng', brandName: 'Mingjiang' }, 'vi'),
    ).toBe('Mô hình lắp ráp 1/100 Tần Thủy Hoàng – Mingjiang 2hand');
    const description = productSeoDescription(kit, 'vi', '611.111 ₫');
    expect(description).toContain('611.111 ₫');
    expect(description).not.toMatch(/98%|đầy đủ phụ kiện/);
  });

  it('gives every page a self canonical, vi/en alternates and an optional noindex', () => {
    const metadata = pageMetadata(base, { locale: 'en', path: '/cua-hang', title: 'Shop', description: 'd' });
    expect(metadata.alternates?.canonical).toBe(`${base}/en/cua-hang`);
    expect(metadata.alternates?.languages).toEqual({
      vi: `${base}/vi/cua-hang`,
      en: `${base}/en/cua-hang`,
      'x-default': `${base}/vi/cua-hang`,
    });
    expect(metadata.robots).toBeUndefined();
    expect(
      pageMetadata(base, { locale: 'vi', path: '/x', title: 't', description: 'd', isNoIndex: true }).robots,
    ).toEqual({
      index: false,
      follow: true,
    });
  });

  it('fits what a search result shows: a whole description and a title that is not cut', () => {
    const long = 'Mua mô hình lắp ráp Gunpla, Gundam, Mecha, Robot và kit Trung Quốc New & 2hand. '.repeat(4);
    const short = pageMetadata(base, { locale: 'vi', path: '/x', title: 'Shop', description: 'Mua mô hình.' });
    expect(short.description).toBe('Mua mô hình.');
    expect(short.title).toBe('Shop');
    const metadata = pageMetadata(base, {
      locale: 'vi',
      path: '/x',
      title: 'Cửa Hàng Mô Hình Lắp Ráp: Gunpla, Mecha, Kit Trung Quốc',
      description: long,
    });
    expect(String(metadata.description).length).toBeLessThanOrEqual(SEARCH_DESCRIPTION_CHARS);
    expect(metadata.description).toMatch(/[^\s,.]…$/);
    expect(long.startsWith(String(metadata.description).slice(0, -1))).toBe(true);
    expect(metadata.title).toEqual({ absolute: 'Cửa Hàng Mô Hình Lắp Ráp: Gunpla, Mecha, Kit Trung Quốc' });
    expect(metadata.openGraph?.title).toBe('Cửa Hàng Mô Hình Lắp Ráp: Gunpla, Mecha, Kit Trung Quốc | Model Universe');
    expect(metadata.openGraph?.description).toBe(long);
    expect(searchDescription('một   hai\nba')).toBe('một hai ba');
  });

  it('keeps a product description within a search result for a typical listing', () => {
    expect(productSeoDescription(kit, 'vi', '611.111 ₫').length).toBeLessThanOrEqual(SEARCH_DESCRIPTION_CHARS);
    expect(productSeoDescription(kit, 'en', '611,111 VND').length).toBeLessThanOrEqual(SEARCH_DESCRIPTION_CHARS + 20);
  });

  it('writes sitemap image URLs as valid XML text', () => {
    expect(sitemapXmlUrl('https://cdn.example/a.jpg?v=1786930688&width=1445')).toBe(
      'https://cdn.example/a.jpg?v=1786930688&amp;width=1445',
    );
    expect(sitemapXmlUrl('https://cdn.example/a.jpg?v=1&amp;w=2')).toBe('https://cdn.example/a.jpg?v=1&amp;w=2');
    expect(sitemapXmlUrl(`https://cdn.example/a<b>"c'.jpg`)).toBe('https://cdn.example/a&lt;b&gt;&quot;c&apos;.jpg');
    expect(sitemapXmlUrl('https://modeluniverse.vn/uploads/products/a.webp')).toBe(
      'https://modeluniverse.vn/uploads/products/a.webp',
    );
  });

  it('marks private pages as not for search engines', () => {
    expect(privatePageMetadata('Giỏ hàng')).toEqual({ title: 'Giỏ hàng', robots: { index: false, follow: false } });
  });

  it('starts breadcrumbs at the localized home page and escapes JSON-LD', () => {
    const crumbs = breadcrumbSchema(base, 'vi', [['Cửa hàng', '/cua-hang']]);
    expect(crumbs.itemListElement.map((item) => item.item)).toEqual([`${base}/vi`, `${base}/vi/cua-hang`]);
    expect(jsonLd({ name: '</script>' })).not.toContain('</script>');
  });

  it('gives the condition variants of one model a single canonical page', () => {
    expect(canonicalOption([{ id: 288 }, { id: 129 }, { id: 287 }]).id).toBe(129);
  });

  it('states the shipping offer from the free-shipping tiers', () => {
    const tiers = [
      { code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 },
      { code: 'SALE25', minOrderVnd: 900_000, maxShippingVnd: 25_000 },
    ];
    expect(shippingOfferText('vi', tiers)).toBe('freeship tới 25k cho đơn đủ điều kiện');
    expect(shippingOfferText('en', tiers)).toBe('free shipping up to 25k VND on eligible orders');
    expect(shippingOfferText('vi', [])).toBeUndefined();
  });

  it('names a category as a kit line without doubling "Mô hình"', () => {
    expect(categoryKitName('Mô hình Motor Nuclear', 'vi')).toBe('Mô hình Motor Nuclear');
    expect(categoryKitName('Mecha Trung Quốc', 'vi')).toBe('Mô hình Mecha Trung Quốc');
    expect(categoryKitName('Mô hình SNAA', 'en')).toBe('SNAA');
  });

  it('moves a renamed product slug to its current page', () => {
    const slugs = [
      'motor-nuclear-mnp-xh21-huo-qubing-hoac-khu-benh',
      'motor-nuclear-mnp-xh19a-yue-fei-nhac-phi-ban-a',
      'motor-nuclear-mnq-xh01-bai-qi-bach-khoi-metal-build',
      'motor-nuclear-mnp-xh01-bai-qi-bach-khoi',
      'cangdao-cd-08-scorpion-musha',
      'cangdao-cd-08-scorpion-musha-special-color-limited',
      'in-era-rt-002-nemesis',
      'in-era-rt-002-nemesis-mechanical-clear-version',
    ];
    expect(successorSlug('mnp-xh21-huo-qubing-hoac-khu-benh', slugs)).toBe(
      'motor-nuclear-mnp-xh21-huo-qubing-hoac-khu-benh',
    );
    expect(successorSlug('mnq-xh01-bai-qi-bach-khoi-metal-build', slugs)).toBe(
      'motor-nuclear-mnq-xh01-bai-qi-bach-khoi-metal-build',
    );
    expect(successorSlug('mnp-xh19a-yue-fei-nhac-phi', slugs)).toBe('motor-nuclear-mnp-xh19a-yue-fei-nhac-phi-ban-a');
    expect(successorSlug('cd-08-scorpion-musha-do-den', slugs)).toBe('cangdao-cd-08-scorpion-musha');
    expect(successorSlug('rt-002-nemesis-mechanical-clear-color', slugs)).toBe(
      'in-era-rt-002-nemesis-mechanical-clear-version',
    );
    expect(successorSlug('nbd-009-lone-shadow-over-zero', slugs)).toBeUndefined();
    expect(successorSlug('tools', slugs)).toBeUndefined();
  });

  it('builds root metadata with metadataBase, icons, and optional verification tags', () => {
    const root = buildRootMetadata({
      siteUrl: base,
      adminUrl: 'https://admin.example/admin/',
      apiUrl: 'https://api.example',
      mediaUrl: undefined,
      hasAssistant: false,
      tagIds: getStorefrontEnv({ NODE_ENV: 'test' }).tagIds,
      googleSiteVerification: 'google-token',
      bingSiteVerification: 'bing-token',
    });
    expect(root.metadataBase?.toString()).toBe(`${base}/`);
    expect(root.applicationName).toBe('Model Universe');
    expect(root.verification).toEqual({
      google: 'google-token',
      other: { 'msvalidate.01': 'bing-token' },
    });

    const englishRoot = buildRootMetadata(
      {
        siteUrl: base,
        adminUrl: 'https://admin.example/admin/',
        apiUrl: 'https://api.example',
        mediaUrl: undefined,
        hasAssistant: false,
        tagIds: getStorefrontEnv({ NODE_ENV: 'test' }).tagIds,
        googleSiteVerification: undefined,
        bingSiteVerification: undefined,
      },
      'en',
    );
    expect(englishRoot.description).toContain('new and pre-owned model kits');
    expect(englishRoot.openGraph?.locale).toBe('en_US');
  });
});
