'use client';

import { cn, Icon, type IconName } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link, usePathname } from '@/i18n/navigation';

const ACCOUNT_PAGES = [
  { key: 'overview', href: '/user-profile', iconName: 'user' },
  { key: 'orders', href: '/order-history', iconName: 'box' },
  { key: 'holds', href: '/reservations', iconName: 'calendar' },
  { key: 'saved', href: '/wishlist', iconName: 'heart' },
  { key: 'notices', href: '/account/notifications', iconName: 'bell' },
  { key: 'addresses', href: '/account/addresses', iconName: 'truck' },
] as const satisfies readonly { readonly key: string; readonly href: string; readonly iconName: IconName }[];

/** On a phone the row is wider than the page. */
const showInRow = (link: HTMLAnchorElement | null): void => {
  const row = link?.parentElement;
  if (row) row.scrollLeft = link.offsetLeft - row.offsetLeft;
};

export const AccountNavIsland = () => {
  const t = useTranslations('account');
  const pathname = usePathname();
  const { status } = useSession();

  if (status !== 'signed-in') return null;
  return (
    <nav aria-label={t('navigation')} className="mt-6 flex gap-2 overflow-x-auto">
      {ACCOUNT_PAGES.map(({ key, href, iconName }) => {
        const isCurrent = pathname === href;
        return (
          <Link
            key={key}
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            ref={isCurrent ? showInRow : undefined}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              isCurrent
                ? 'border-navy-950 bg-navy-950 text-white'
                : 'border-ivory-line bg-surface text-ink hover:border-brand',
            )}
          >
            <Icon name={iconName} size={17} />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
};
