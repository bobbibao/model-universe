import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateMetadata as aboutMetadata } from '@/app/[locale]/about/page';
import { generateMetadata as contactMetadata } from '@/app/[locale]/contact/page';
import { generateMetadata as categoryMetadata } from '@/app/[locale]/cua-hang/[category]/page';
import { generateMetadata as shopMetadata } from '@/app/[locale]/cua-hang/page';
import { generateMetadata as guideDetailMetadata } from '@/app/[locale]/huong-dan/[slug]/page';
import { generateMetadata as guidesMetadata } from '@/app/[locale]/huong-dan/page';
import { generateMetadata as homeMetadata } from '@/app/[locale]/page';
import { generateMetadata as productMetadata } from '@/app/[locale]/san-pham/[slug]/page';
import { generateMetadata as loyaltyMetadata } from '@/app/[locale]/services/loyalty/page';
import { generateMetadata as servicesMetadata } from '@/app/[locale]/services/page';
import { generateMetadata as partnerMetadata } from '@/app/[locale]/services/partner/page';
import { generateMetadata as pawnMetadata } from '@/app/[locale]/services/pawn/page';
import { generateMetadata as reserveMetadata } from '@/app/[locale]/services/reserve/page';
import { generateMetadata as sellMetadata } from '@/app/[locale]/services/sell/page';
import { generateMetadata as tradeMetadata } from '@/app/[locale]/services/trade/page';
import { generateMetadata as dealsMetadata } from '@/app/[locale]/uu-dai/page';
import { stubShopApi } from './fake-shop-api';

const base = 'https://modeluniverse.vn';

describe('localized route metadata parity', () => {
  beforeEach(() => {
    vi.stubEnv('SHOP_PUBLIC_URL', base);
    stubShopApi();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ['home', '', homeMetadata],
    ['about', '/about', aboutMetadata],
    ['contact', '/contact', contactMetadata],
    ['guides', '/huong-dan', guidesMetadata],
    ['services', '/services', servicesMetadata],
    ['sell', '/services/sell', sellMetadata],
    ['trade', '/services/trade', tradeMetadata],
    ['pawn', '/services/pawn', pawnMetadata],
    ['loyalty', '/services/loyalty', loyaltyMetadata],
    ['partner', '/services/partner', partnerMetadata],
    ['shop', '/cua-hang', shopMetadata],
    ['deals', '/uu-dai', dealsMetadata],
  ] as const)('%s exposes vi/en canonical, hreflang, and x-default -> /vi', async (_, path, fn) => {
    for (const locale of ['vi', 'en'] as const) {
      const metadata = await fn({ params: Promise.resolve({ locale }) });
      expect(metadata.alternates?.canonical).toBe(`${base}/${locale}${path}`);
      expect(metadata.alternates?.languages).toEqual({
        vi: `${base}/vi${path}`,
        en: `${base}/en${path}`,
        'x-default': `${base}/vi${path}`,
      });
      expect(metadata.description).toBeTruthy();
    }
  });

  it('builds guide, category, and product dynamic metadata with canonical and hreflang', async () => {
    const guideMeta = await guideDetailMetadata({
      params: Promise.resolve({ locale: 'vi', slug: 'gunpla-la-gi-phan-biet-hg-rg-mg-pg' }),
    });
    expect(guideMeta.alternates?.canonical).toBe(`${base}/vi/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg`);

    const categoryMeta = await categoryMetadata({
      params: Promise.resolve({ locale: 'en', category: 'mo-hinh-gunpla' }),
    });
    expect(categoryMeta.alternates?.canonical).toBe(`${base}/en/cua-hang/mo-hinh-gunpla`);

    const productMeta = await productMetadata({
      params: Promise.resolve({ locale: 'vi', slug: 'motor-nuclear-ao-bing' }),
      searchParams: Promise.resolve({}),
    });
    expect(productMeta.alternates?.canonical).toBe(`${base}/vi/san-pham/motor-nuclear-ao-bing`);
    expect(productMeta.openGraph?.images).toBeDefined();
  });

  it('keeps /services/reserve marked noindex, nofollow like web-ecommerce', async () => {
    const viMeta = await reserveMetadata({ params: Promise.resolve({ locale: 'vi' }) });
    const enMeta = await reserveMetadata({ params: Promise.resolve({ locale: 'en' }) });
    expect(viMeta).toEqual({ title: 'Giữ hàng của tôi', robots: { index: false, follow: false } });
    expect(enMeta).toEqual({ title: 'My holds', robots: { index: false, follow: false } });
  });
});
