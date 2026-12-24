'use client';

import { Icon, SiteHeader, type ISiteHeaderLinkProps, type ISiteNavItem } from '@mu/ui';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { countOf } from '@/features/bag/bag';
import { useBag } from '@/features/bag/use-bag';
import { SEARCH_FIELD_ID } from '@/features/catalog/search';
import { useSession } from '@/features/session/islands/session-provider.island';
import { type Locale } from '@/i18n/config';
import { Link, usePathname } from '@/i18n/navigation';
import { BrandWordmark } from '../components/brand-wordmark';
import { PRIMARY_NAV_ROUTES } from '../nav-routes';

const ASSISTANT_PATH = '/assistant';

interface IStorefrontHeaderLabels {
  readonly navCatalog: string;
  readonly navOffers: string;
  readonly navServices: string;
  readonly navGuides: string;
  /** Without it the shop has no assistant. */
  readonly navAssistant?: string | undefined;
  readonly navSearch: string;
  readonly navSaved: string;
  readonly navContact: string;
  readonly navSignIn: string;
  readonly navAccount: string;
  readonly navCart: string;
  readonly mainNav: string;
  readonly menuNav: string;
  readonly menu: string;
  readonly closeMenu: string;
  readonly languageSwitch: string;
}

export interface IStorefrontHeaderIslandProps {
  readonly locale: Locale;
  readonly labels: IStorefrontHeaderLabels;
}

const LocaleSwitchLink = ({ locale, label }: { readonly locale: Locale; readonly label: string }) => {
  const pathname = usePathname();
  const search = useSearchParams();
  const targetLocale: Locale = locale === 'vi' ? 'en' : 'vi';
  const query = search.toString();
  const switchHref = `/${targetLocale}${pathname === '/' ? '' : pathname}${query ? `?${query}` : ''}`;

  return (
    <a
      href={switchHref}
      lang={targetLocale}
      hrefLang={targetLocale}
      aria-label={label}
      title={label}
      className="inline-flex h-11 min-w-11 items-center justify-center rounded-control border border-white/15 px-3 text-xs font-semibold tracking-wider text-cream transition-colors hover:border-brand-glow hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
    >
      {locale === 'vi' ? 'EN' : 'VI'}
    </a>
  );
};

const SearchLink = ({ label }: { readonly label: string }) => (
  <Link
    href={`/cua-hang#${SEARCH_FIELD_ID}`}
    aria-label={label}
    title={label}
    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
  >
    <Icon name="search" size={19} />
  </Link>
);

const AccountLink = ({ labels }: Pick<IStorefrontHeaderIslandProps, 'labels'>) => {
  const { status } = useSession();
  const isSignedIn = status === 'signed-in';
  const label = isSignedIn ? labels.navAccount : labels.navSignIn;

  return (
    <Link
      href={isSignedIn ? '/user-profile' : '/auth/signin'}
      aria-label={label}
      title={label}
      className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-cream transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
    >
      <Icon name="user" size={19} />
      {isSignedIn ? (
        <span aria-hidden="true" className="absolute top-2 right-2 h-2 w-2 rounded-full bg-brand-glow" />
      ) : null}
    </Link>
  );
};

export const StorefrontHeaderIsland = ({ locale, labels }: IStorefrontHeaderIslandProps) => {
  const pathname = usePathname();
  const { items } = useBag();

  const routeLabels = {
    catalogShort: labels.navCatalog,
    offers: labels.navOffers,
    servicesShort: labels.navServices,
    guides: labels.navGuides,
    about: '',
    contact: labels.navContact,
  } as const;

  const isRouteActive = (href: string): boolean => pathname === href || pathname.startsWith(`${href}/`);

  const navItems: readonly ISiteNavItem[] = [
    ...PRIMARY_NAV_ROUTES.map(({ key, href }) => ({ key, label: routeLabels[key], href })),
    ...(labels.navAssistant === undefined
      ? []
      : [{ key: 'assistant', label: labels.navAssistant, href: ASSISTANT_PATH }]),
  ].map((item) => ({ ...item, isActive: isRouteActive(item.href) }));

  const localeSwitch = (
    <Suspense
      fallback={
        <a
          href={locale === 'vi' ? '/en' : '/vi'}
          aria-label={labels.languageSwitch}
          className="inline-flex h-11 min-w-11 items-center justify-center rounded-control border border-white/15 px-3 text-xs font-semibold tracking-wider text-cream"
        >
          {locale === 'vi' ? 'EN' : 'VI'}
        </a>
      }
    >
      <LocaleSwitchLink locale={locale} label={labels.languageSwitch} />
    </Suspense>
  );

  const renderHeaderLink = ({ href, className, children, ariaCurrent, ariaLabel, onClick }: ISiteHeaderLinkProps) => (
    <Link href={href} className={className} aria-current={ariaCurrent} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </Link>
  );

  return (
    <SiteHeader
      brand={<BrandWordmark />}
      navItems={navItems}
      navLabel={labels.mainNav}
      mobileNavLabel={labels.menuNav}
      menuLabel={labels.menu}
      closeMenuLabel={labels.closeMenu}
      mobileMenuTitle={labels.menu}
      renderLink={renderHeaderLink}
      cartHref="/cart"
      cartCount={countOf(items)}
      cartLabel={labels.navCart}
      actionsSlot={
        <div className="flex items-center gap-1.5">
          {localeSwitch}
          <SearchLink label={labels.navSearch} />
          <Link
            href="/wishlist"
            aria-label={labels.navSaved}
            title={labels.navSaved}
            className="hidden h-11 w-11 items-center justify-center rounded-full text-cream transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow sm:inline-flex"
          >
            <Icon name="heart" size={19} />
          </Link>
          <AccountLink labels={labels} />
          <Link
            href="/contact"
            className="hidden min-h-11 items-center gap-2 rounded-control border border-white/15 px-3.5 text-sm font-medium text-cream transition-colors hover:border-brand-glow hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow sm:inline-flex"
          >
            <Icon name="phone" size={16} />
            <span>{labels.navContact}</span>
          </Link>
        </div>
      }
      compactActionsSlot={
        <span className="max-[374px]:hidden">
          <SearchLink label={labels.navSearch} />
        </span>
      }
      mobileFooterSlot={
        <div className="grid grid-cols-1 gap-2">
          <div className="flex items-center justify-between">
            {localeSwitch}
            <SearchLink label={labels.navSearch} />
            <AccountLink labels={labels} />
          </div>
          <Link
            href="/wishlist"
            className="flex min-h-11 items-center justify-center gap-2 rounded-control border border-white/15 px-4 text-sm font-medium text-cream transition-colors hover:border-brand-glow hover:text-white"
          >
            <Icon name="heart" size={16} />
            <span>{labels.navSaved}</span>
          </Link>
          <Link
            href="/contact"
            className="flex min-h-11 items-center justify-center gap-2 rounded-control bg-brand px-4 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-deep"
          >
            <Icon name="phone" size={16} />
            <span>{labels.navContact}</span>
          </Link>
        </div>
      }
    />
  );
};
