import { notFound } from 'next/navigation';
import { AuthCard } from '@/features/session/components/auth-card';
import { SignInFormIsland } from '@/features/session/islands/sign-in-form.island';
import { safeReturnPath } from '@/features/session/return-path';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { firstOf, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ISignInPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('signIn');

export default async function SignInPage({ params, searchParams }: ISignInPageProps) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'signIn');

  return (
    <PageTexts locale={locale} namespaces={['refusals', 'signIn']}>
      <AuthCard title={t('title')} intro={t('intro')}>
        <SignInFormIsland
          email={firstOf(search.email) ?? ''}
          returnPath={safeReturnPath(firstOf(search.redirect)) ?? '/'}
          isGoogleRefused={search.google !== undefined}
          isNewAccount={search.created !== undefined}
        />
      </AuthCard>
    </PageTexts>
  );
}
