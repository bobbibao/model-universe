'use client';

import { cn } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { LineIcon, type LineIconName } from '@/components/line-icon';
import { useUnreadNotices } from '@/features/notices/islands/unread-notices.island';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link, usePathname } from '@/i18n/navigation';

const ACCOUNT_PAGES = [
  { key: 'overview', href: '/user-profile', iconName: 'users' },
  { key: 'orders', href: '/order-history', iconName: 'box' },
  { key: 'holds', href: '/reservations', iconName: 'calendar' },
  { key: 'services', href: '/services?tab=history', iconName: 'exchange' },
  { key: 'saved', href: '/wishlist', iconName: 'heart' },
  { key: 'notices', href: '/account/notifications', iconName: 'megaphone' },
  { key: 'addresses', href: '/account/addresses', iconName: 'truck' },
  { key: 'assistant', href: '/account/assistant', iconName: 'spark' },
] as const satisfies readonly { readonly key: string; readonly href: string; readonly iconName: LineIconName }[];

/** On a phone the row is wider than the page. */
const showInRow = (link: HTMLAnchorElement | null): void => {
  const row = link?.parentElement;
  if (row) row.scrollLeft = link.offsetLeft;
};

export const AccountNavIsland = ({ hasAssistant }: { readonly hasAssistant: boolean }) => {
  const t = useTranslations('account');
  const pathname = usePathname();
  const { status } = useSession();
  const { count: unreadCount } = useUnreadNotices();

  if (status !== 'signed-in') return null;
  return (
    <nav aria-label={t('navigation')} className="relative mt-6 flex gap-2 overflow-x-auto">
      {ACCOUNT_PAGES.filter(({ key }) => hasAssistant || key !== 'assistant').map(({ key, href, iconName }) => {
        const isCurrent = pathname === href;
        const badge = key === 'notices' ? unreadCount : 0;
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
            <LineIcon name={iconName} size={17} />
            {t(key)}
            {badge > 0 ? (
              <span className="rounded-full bg-brand px-2 text-xs leading-5 font-semibold text-brand-ink tabular-nums">
                {badge}
                <span className="sr-only"> {t('unreadNotices')}</span>
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
};
