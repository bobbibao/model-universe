import createNextIntlPlugin from 'next-intl/plugin';
import type { NextConfig } from 'next';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** Where the shop runs, its proxy answers `/api` on the host of the pages; a developer has no such proxy. */
const developmentRewrites = (): { source: string; destination: string }[] =>
  process.env.NODE_ENV === 'development'
    ? [{ source: '/api/:path*', destination: `${process.env.SHOP_API_URL ?? 'http://localhost:3000'}/api/:path*` }]
    : [];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  output: 'standalone',
  transpilePackages: ['@mu/ui'],
  // Render metadata (title, canonical, hreflang) in <head> for every visitor instead of streaming into <body>.
  htmlLimitedBots: /.*/,
  // `app/global-not-found.tsx`: the only way to a 404 page from the server while the root layout is in `[locale]`.
  experimental: { globalNotFound: true },
  images: {
    formats: ['image/avif', 'image/webp'],
    // A changed photo gets a new address. The cache lives in the memory of the container, so it has a limit.
    minimumCacheTTL: 7 * 24 * 60 * 60,
    maximumDiskCacheSize: 256 * 1024 * 1024,
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: '**' },
    ],
  },
  rewrites: developmentRewrites,
  redirects() {
    return [
      { source: '/:locale(vi|en)/shop', destination: '/:locale/cua-hang', permanent: true },
      { source: '/shop', destination: '/vi/cua-hang', permanent: true },
      { source: '/:locale(vi|en)/:legacy(search|kit-finder)', destination: '/:locale/cua-hang', permanent: true },
      { source: '/:locale(vi|en)/login', destination: '/:locale/auth/signin', permanent: false },
      { source: '/:locale(vi|en)/register', destination: '/:locale/auth/signup', permanent: false },
      { source: '/login', destination: '/vi/auth/signin', permanent: false },
      { source: '/register', destination: '/vi/auth/signup', permanent: false },
      { source: '/about-us', destination: '/vi/about', permanent: false },
      { source: '/:locale(vi|en)/about-us', destination: '/:locale/about', permanent: false },
    ];
  },
};

export default withNextIntl(nextConfig);
