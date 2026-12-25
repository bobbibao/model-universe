import { notFound } from 'next/navigation';
import { ForgotPasswordPage } from '@/features/session/pages/forgot-password-page';
import { isLocale } from '@/i18n/config';
import { firstOf, type PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IForgotPasswordPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('forgotPassword');

export default async function Page({ params, searchParams }: IForgotPasswordPageProps) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return <ForgotPasswordPage locale={locale} email={firstOf(search.email) ?? ''} />;
}
