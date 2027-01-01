'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { BrandLogo } from '@/components/brand/brand-logo';
import { LineIcon } from '@/components/icons/line-icon';
import { useOptionalAssistant } from '@/features/assistant/components/assistant-provider';
import { countOf } from '@/features/bag/utils/bag';
import { useBag } from '@/features/bag/hooks/use-bag';
import { SEARCH_FIELD_ID } from '@/features/catalog/utils/search';
import { useSession } from '@/features/session/components/session-provider';
import type { Locale } from '@/i18n/config';
import { Link, usePathname } from '@/i18n/navigation';
import { PRIMARY_NAV_ROUTES } from '../utils/nav-routes';
import '../styles/store-header.css';

export interface IStoreHeaderProps {
  readonly locale: Locale;
  readonly hasAssistant: boolean;
}

const useIsActive = (): ((href: string) => boolean) => {
  const pathname = usePathname();
  return (href) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (href === '/reservations' && pathname === '/services/reserve');
};

const useAccountLink = () => {
  const t = useTranslations('nav');
  const { status } = useSession();
  return status === 'signed-in'
    ? { href: '/user-profile', label: t('account') }
    : { href: '/auth/signin', label: t('signin') };
};

const LanguageLink = ({ locale, query = '' }: { readonly locale: Locale; readonly query?: string }) => {
  const pathname = usePathname();
  const other = locale === 'vi' ? 'en' : 'vi';
  const label = locale === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt';
  return (
    <a
      className="store-language"
      href={`/${other}${pathname}${query && `?${query}`}`}
      aria-label={`${other.toUpperCase()}, ${label}`}
      title={label}
    >
      {other.toUpperCase()}
    </a>
  );
};

const LanguageLinkWithQuery = ({ locale }: { readonly locale: Locale }) => (
  <LanguageLink locale={locale} query={useSearchParams().toString()} />
);

const BagLink = () => {
  const t = useTranslations('nav');
  const count = countOf(useBag().items);
  return (
    <Link
      href="/cart"
      className="store-tool store-cart-tool relative"
      aria-label={`${t('cart')} · ${t('bagCount', { count })}`}
    >
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
      {count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-brand-ink">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
};

/** The bars that float above the tabs of a phone read the real height of these, which grows with the phone's own bar. */
const MobileNav = ({ hasAssistant }: Pick<IStoreHeaderProps, 'hasAssistant'>) => {
  const assistant = useOptionalAssistant();
  const t = useTranslations('nav');
  const pathname = usePathname();
  const isActive = useIsActive();
  const account = useAccountLink();
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = nav.current;
    if (!element) return undefined;
    const root = document.documentElement;
    const sync = (): void => {
      root.style.setProperty('--mu-bottom-nav-h', `${String(element.offsetHeight)}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    window.addEventListener('resize', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
      root.style.removeProperty('--mu-bottom-nav-h');
    };
  }, []);

  const current = (isCurrent: boolean): 'page' | undefined => (isCurrent ? 'page' : undefined);
  return (
    <nav ref={nav} className="mu-mobile-nav" aria-label={t('quickNav')}>
      <Link href="/" aria-current={current(pathname === '/')}>
        <LineIcon name="dashboard" size={20} />
        {t('home')}
      </Link>
      <Link href="/cua-hang" aria-label={t('shop')} aria-current={current(pathname.startsWith('/cua-hang'))}>
        <LineIcon name="box" size={20} />
        {t('mobileShop')}
      </Link>
      <Link href="/reservations" aria-current={current(isActive('/reservations'))}>
        <LineIcon name="calendar" size={20} />
        {t('holds')}
      </Link>
      {hasAssistant ? (
        <button
          type="button"
          aria-label={t('assistant')}
          onClick={() => {
            assistant?.setIsPanelOpen(true);
          }}
        >
          <LineIcon name="spark" size={20} />
          {t('mobileAssistant')}
        </button>
      ) : null}
      <Link href={account.href}>
        <LineIcon name="users" size={20} />
        {t('account')}
      </Link>
    </nav>
  );
};

export const StoreHeader = ({ locale, hasAssistant }: IStoreHeaderProps) => {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const isActive = useIsActive();
  const account = useAccountLink();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setIsMenuOpen(false);
      menuButton.current?.focus();
    };
    const closeOutside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setIsMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [isMenuOpen]);

  const links = [
    ...PRIMARY_NAV_ROUTES,
    ...(hasAssistant ? [{ key: 'assistantShort', href: '/assistant' } as const] : []),
  ].map(({ key, href }) => ({ key, href, isCurrent: isActive(href) }));
  const close = (): void => {
    setIsMenuOpen(false);
  };

  return (
    <>
      <header
        className="mu-header store-header"
        ref={header}
        onBlur={({ relatedTarget, currentTarget }) => {
          if (relatedTarget && !currentTarget.contains(relatedTarget)) close();
        }}
      >
        <div className="mu-wrap store-header-inner">
          <BrandLogo className="store-brand" />
          <nav className="store-primary-nav" aria-label={t('mainNav')}>
            {links.map(({ key, href, isCurrent }) => (
              <Link
                key={key}
                href={href}
                className={key === 'offers' ? 'store-offers-link' : undefined}
                aria-current={isCurrent ? 'page' : undefined}
              >
                {t(key)}
              </Link>
            ))}
          </nav>
          <div className="store-header-tools">
            <Suspense fallback={<LanguageLink locale={locale} />}>
              <LanguageLinkWithQuery locale={locale} />
            </Suspense>
            <span className="store-header-divider" aria-hidden="true" />
            <Link
              className="store-tool"
              href={`/cua-hang#${SEARCH_FIELD_ID}`}
              aria-label={t('search')}
              title={t('search')}
            >
              <LineIcon name="search" size={19} />
            </Link>
            <Link
              className="store-tool store-desktop-action"
              href="/wishlist"
              aria-label={t('saved')}
              title={t('saved')}
              aria-current={isActive('/wishlist') ? 'page' : undefined}
            >
              <LineIcon name="heart" size={19} />
            </Link>
            <Link
              className="store-account store-desktop-action"
              href={account.href}
              aria-label={account.label}
              title={account.label}
            >
              <LineIcon name="users" size={18} />
              <span>{account.label}</span>
            </Link>
            <BagLink />
            <button
              className="store-tool store-menu-button"
              ref={menuButton}
              type="button"
              aria-label={t('menu')}
              aria-expanded={isMenuOpen}
              aria-controls="store-mobile-menu"
              onClick={() => {
                setIsMenuOpen(!isMenuOpen);
              }}
            >
              <LineIcon name={isMenuOpen ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </div>
        {isMenuOpen ? (
          <nav id="store-mobile-menu" className="store-mobile-menu" aria-label={t('menuNav')}>
            {links.map(({ key, href, isCurrent }) => (
              <Link key={key} href={href} aria-current={isCurrent ? 'page' : undefined} onClick={close}>
                <span>{t(key)}</span>
                <LineIcon name="arrow" size={16} />
              </Link>
            ))}
            <div className="store-menu-secondary">
              <Link href="/wishlist" onClick={close}>
                <LineIcon name="heart" size={17} />
                {t('saved')}
              </Link>
              <Link href={account.href} onClick={close}>
                <LineIcon name="users" size={17} />
                {account.label}
              </Link>
            </div>
          </nav>
        ) : null}
      </header>
      <MobileNav hasAssistant={hasAssistant} />
    </>
  );
};
