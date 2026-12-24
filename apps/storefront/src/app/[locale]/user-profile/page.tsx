import { notFound, redirect } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { MembershipCardIsland } from '@/features/account/islands/membership-card.island';
import { ProfileCardIsland } from '@/features/account/islands/profile-card.island';
import { SecurityCardIsland } from '@/features/account/islands/security-card.island';
import { isLocale, localizePath } from '@/i18n/config';
import type { PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IUserProfilePageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

/** Emails and bookmarks of the shop open these parts of the account here. */
const MOVED_SECTIONS: ReadonlyMap<string, string> = new Map([
  ['addresses', '/account/addresses'],
  ['inbox', '/account/notifications'],
  ['loyalty', '/services/loyalty'],
  ['membership', '/services/loyalty'],
  ['orders', '/order-history'],
]);

export const generateMetadata = localizedPrivateMetadata('account');

export default async function UserProfilePage({ params, searchParams }: IUserProfilePageProps) {
  const [{ locale }, { section }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const moved = MOVED_SECTIONS.get(String(section));
  if (moved) redirect(localizePath(locale, moved));

  return (
    <AccountPageView locale={locale}>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <ProfileCardIsland />
        <div className="grid gap-6">
          <MembershipCardIsland />
          <SecurityCardIsland />
        </div>
      </div>
    </AccountPageView>
  );
}
