import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';
import { routing } from './i18n/routing';

const localize = createMiddleware(routing);

/** The session of the shop. Whether it still counts is for the api to say; without it nobody is signed in. */
const SESSION_COOKIE = 'access_token';
/** Pages of one customer. A guest signs in first and comes back. */
const ACCOUNT_PAGE = /^\/(vi|en)\/(?:user-profile|order-history|wishlist|thank-you|account|partner)(?:\/|$)/;

export function proxy(request: NextRequest): NextResponse {
  // Bare root always redirects permanently (308) to /vi so search engines pass domain signals to /vi.
  if (request.nextUrl.pathname === '/') {
    return NextResponse.redirect(new URL(`/vi${request.nextUrl.search}`, request.url), 308);
  }

  const { pathname, search } = request.nextUrl;
  const locale = ACCOUNT_PAGE.exec(pathname)?.[1];
  if (locale !== undefined && !request.cookies.has(SESSION_COOKIE)) {
    const signIn = new URL(`/${locale}/auth/signin`, request.url);
    signIn.searchParams.set('redirect', `${pathname}${search}`);
    return NextResponse.redirect(signIn);
  }

  const response = localize(request);
  // Any unprefixed path (/about, /cua-hang, /san-pham/x) moves permanently (308) to /vi/..., not next-intl's 307.
  const location = response.headers.get('location');
  if (response.status === 307 && location) {
    return NextResponse.redirect(new URL(location, request.url), 308);
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!api|uploads|images|icons|fonts|_next|llms\\.txt|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|.*\\..*).*)',
  ],
};
