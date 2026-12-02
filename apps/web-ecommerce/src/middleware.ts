import createMiddleware from 'next-intl/middleware';
import { locales, withoutLocale } from '@/i18n/config';
import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/shared/server/utils/JwtUtils';
import { STAFF_HOME, staffMayOpen } from './shared/staff-access';

// Page-level guard for navigation only; the Express API enforces authorization on every data request.
// No hreflang Link header: the pages declare their own alternates (x-default = /vi), and next-intl's header pointed
// x-default at the unprefixed URL, which Google then chose as canonical.
const localize = createMiddleware({
  locales,
  defaultLocale: 'vi',
  localePrefix: 'always',
  localeDetection: false,
  alternateLinks: false,
});
const ACCOUNT_PATHS = ['/user-profile', '/order-history', '/wishlist', '/thank-you', '/account', '/partner'];
const GUEST_ONLY_PATHS = ['/auth/signin', '/auth/signup'];

const matchesPath = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

// Older product links (/shop/product/<id>) move permanently to the SEO path (/san-pham/<slug>): a real 308 for search
// engines, resolved through the public product endpoint.
const LEGACY_PRODUCT = /^\/(vi|en)\/shop\/product\/(\d+)\/?$/;
async function legacyProductRedirect(request: NextRequest) {
  const match = LEGACY_PRODUCT.exec(request.nextUrl.pathname);
  if (!match) return null;
  try {
    const port = Number(process.env.PORT || 6050);
    const response = await fetch(`http://127.0.0.1:${port}/api/products/${match[2]}`, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return null;
    const product = (await response.json()) as { slug?: string };
    if (!product.slug) return null;
    return NextResponse.redirect(new URL(`/${match[1]}/san-pham/${product.slug}${request.nextUrl.search}`, request.url), 308);
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  // The bare domain always opens the Vietnamese home page: a permanent 308 (next-intl answers 307), so search engines
  // pass the domain's signals to /vi instead of treating the redirect as temporary.
  if (request.nextUrl.pathname === '/') {
    return NextResponse.redirect(new URL(`/vi${request.nextUrl.search}`, request.url), 308);
  }
  const legacy = await legacyProductRedirect(request);
  if (legacy) return legacy;
  const { search } = request.nextUrl;
  const pathname = withoutLocale(request.nextUrl.pathname);
  const locale = request.nextUrl.pathname.split('/')[1] === 'en' ? 'en' : 'vi';
  const session = await verifySessionToken(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  const isAdminPath = matchesPath(pathname, '/admin');
  const requiresLogin = isAdminPath || ACCOUNT_PATHS.some((path) => matchesPath(pathname, path));

  if (isAdminPath && request.nextUrl.pathname.startsWith('/en/admin')) {
    const viPath = request.nextUrl.pathname.replace(/^\/en\/admin/, '/vi/admin');
    return NextResponse.redirect(new URL(`${viPath}${search}`, request.url));
  }

  if (requiresLogin && !session) {
    const targetLocale = isAdminPath ? 'vi' : locale;
    const signInUrl = new URL(`/${targetLocale}/auth/signin`, request.url);
    const redirectPath = isAdminPath && request.nextUrl.pathname.startsWith('/en/admin')
      ? request.nextUrl.pathname.replace(/^\/en\/admin/, '/vi/admin')
      : request.nextUrl.pathname;
    signInUrl.searchParams.set('redirect', `${redirectPath}${search}`);
    return NextResponse.redirect(signInUrl);
  }
  // Staff open the admin pages src/shared/staff-access.ts lists; anything else sends them to the orders.
  if (isAdminPath && session?.role === 'STAFF' && !staffMayOpen(pathname)) {
    return NextResponse.redirect(new URL(`/vi${STAFF_HOME}`, request.url));
  }
  if (isAdminPath && session?.role !== 'ADMIN' && session?.role !== 'STAFF') {
    return NextResponse.redirect(new URL(`/${locale}`, request.url));
  }
  if (session && GUEST_ONLY_PATHS.includes(pathname)) {
    const home = session.role === 'ADMIN' ? 'vi/admin/dashboard' : session.role === 'STAFF' ? `vi${STAFF_HOME}` : locale;
    return NextResponse.redirect(new URL(`/${home}`, request.url));
  }
  const response = localize(request);
  // An unprefixed path (/san-pham/x) moves permanently to /vi/...: a 308, not next-intl's temporary 307.
  const location = response.headers.get('location');
  if (response.status === 307 && location) return NextResponse.redirect(new URL(location, request.url), 308);
  return response;
}

export const config = { matcher: ['/((?!api|uploads|images|fonts|_next|.*\\..*).*)'] };
