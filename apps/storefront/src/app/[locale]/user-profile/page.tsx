import { notFound } from 'next/navigation';
import { AccountPage } from '@/features/account/pages/account-page';
import { ORDER_TEXTS } from '@/features/orders/utils/order-texts';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { getStorefrontEnv } from '@/lib/shop/env';
import type { PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IUserProfilePageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('account');

export default async function Page({ params, searchParams }: IUserProfilePageProps) {
  const [{ locale }, { section }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const { hasAssistant, adminUrl } = getStorefrontEnv();
  const requestedSection = Array.isArray(section) ? section[0] : section;

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        ...ORDER_TEXTS,
        'account',
        'accountHub',
        'address',
        'common',
        'customerTools',
        'experience',
        'loyalty',
        'member',
        'nav',
        'notices',
        'passwordReset',
        'profile',
        'rewardCelebration',
        'signIn',
      ]}
    >
      <AccountPage requestedSection={requestedSection} hasAssistant={hasAssistant} adminUrl={adminUrl} />
    </PageTexts>
  );
}
