import { notFound, redirect } from 'next/navigation';
import { AccountPageView } from '@/features/account/components/account-page-view';
import { CustomerMemoryIsland } from '@/features/assistant/islands/customer-memory.island';
import { isLocale, localizePath } from '@/i18n/config';
import { getStorefrontEnv } from '@/lib/env';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('assistantMemory');

export default async function AssistantMemoryPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (!getStorefrontEnv().hasAssistant) redirect(localizePath(locale, '/user-profile'));

  return (
    <AccountPageView locale={locale} namespaces={['assistantMemory']}>
      <div className="mu-wrap mu-section">
        <CustomerMemoryIsland />
      </div>
    </AccountPageView>
  );
}
