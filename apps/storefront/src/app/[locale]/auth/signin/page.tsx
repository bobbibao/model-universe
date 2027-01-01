import { notFound } from 'next/navigation';
import { SignInPage } from '@/features/session/pages/sign-in-page';
import { safeReturnPath } from '@/features/session/utils/return-path';
import { isLocale } from '@/i18n/config';
import { firstOf, type PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ISignInPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('signIn');

export default async function Page({ params, searchParams }: ISignInPageProps) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return (
    <SignInPage
      locale={locale}
      email={firstOf(search.email) ?? ''}
      returnPath={safeReturnPath(firstOf(search.redirect)) ?? '/'}
      isGoogleRefused={search.google !== undefined}
    />
  );
}
