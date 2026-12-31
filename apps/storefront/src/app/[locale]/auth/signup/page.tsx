import { notFound } from 'next/navigation';
import { SignUpPage } from '@/features/session/pages/sign-up-page';
import { isLocale } from '@/i18n/config';
import { firstOf, type PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ISignUpPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('signUp');

export default async function Page({ params, searchParams }: ISignUpPageProps) {
  const [{ locale }, { ref }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return <SignUpPage locale={locale} referralCode={firstOf(ref) ?? ''} />;
}
