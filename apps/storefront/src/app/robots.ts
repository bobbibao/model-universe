import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/shop/env';

export const dynamic = 'force-dynamic';

// /robots.txt: public storefront allowed; admin, cart, account, auth and internal search paths disallowed.
export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/_next/static/', '/_next/image', '/images/'],
      disallow: [
        '/api/',
        '/*/admin',
        '/*/admin/*',
        '/*/cart',
        '/*/thank-you',
        '/*/user-profile',
        '/*/order-history',
        '/*/account',
        '/*/account/*',
        '/*/search',
        '/*/auth/',
        '/*/auth/*',
        '/*/wishlist',
        '/*/reservations',
        '/*/services/reserve',
        '/*/partner',
        '/*/partner/*',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
