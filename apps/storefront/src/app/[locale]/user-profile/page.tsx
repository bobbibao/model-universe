import { notFound } from 'next/navigation';
import { AccountHubIsland } from '@/features/account/islands/account-hub.island';
import { UnreadNoticesProvider } from '@/features/notices/islands/unread-notices.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { getStorefrontEnv } from '@/lib/env';
import type { PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IUserProfilePageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('account');

export default async function UserProfilePage({ params, searchParams }: IUserProfilePageProps) {
  const [{ locale }, { section }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const requestedSection = Array.isArray(section) ? section[0] : section;

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        'account',
        'accountHub',
        'addressPicker',
        'addresses',
        'calendar',
        'cancellation',
        'common',
        'customerTools',
        'experience',
        'loyalty',
        'member',
        'membership',
        'nav',
        'notices',
        'orders',
        'passwordReset',
        'profile',
        'refundRequest',
        'refusals',
        'rewardCelebration',
        'signIn',
        'supportResolution',
        'tiers',
      ]}
    >
      <UnreadNoticesProvider>
        <AccountHubIsland requestedSection={requestedSection} hasAssistant={getStorefrontEnv().hasAssistant} />
      </UnreadNoticesProvider>
    </PageTexts>
  );
}
