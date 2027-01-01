import createNextIntlPlugin from 'next-intl/plugin';
import type { NextConfig } from 'next';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

if (process.env.NODE_ENV === 'development') {
  // If the dev runner exits first, Next logs each uncaught EPIPE back to the same closed pipe.
  const handleOutputError = (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') throw error;
  };
  process.stdout.on('error', handleOutputError);
  process.stderr.on('error', handleOutputError);
}

/** What the api answers on the host of the pages, as in `infra/Caddyfile`. */
const API_PATHS = [
  '/api/:path*',
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/api/mcp/admin',
  '/.well-known/oauth-protected-resource/api/mcp/account',
];

/** Where the shop runs, its proxy does this; a developer has no such proxy. */
const developmentRewrites = (): { source: string; destination: string }[] =>
  process.env.NODE_ENV === 'development'
    ? API_PATHS.map((path) => ({
        source: path,
        destination: `${process.env.SHOP_API_URL ?? 'http://localhost:3000'}${path}`,
      }))
    : [];

/** The admin site has a port of its own there (`apps/admin/vite.config.ts`). */
const developmentRedirects = (): { source: string; destination: string; permanent: false }[] =>
  process.env.NODE_ENV === 'development'
    ? ['/admin/:path*', '/:locale(vi|en)/admin/:path*'].map((source) => ({
        source,
        destination: 'http://localhost:6051/admin/:path*',
        permanent: false,
      }))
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
  // `proxyTimeout` is of `developmentRewrites`: a model on a developer's machine may think for longer than 30 seconds.
  experimental: { globalNotFound: true, proxyTimeout: 180_000 },
  // Photos come in their final size from the media host. This also closes `/_next/image`, which would fetch and resize
  // a picture of any address for anybody.
  images: { unoptimized: true },
  rewrites: developmentRewrites,
  redirects() {
    return [
      ...developmentRedirects(),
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
