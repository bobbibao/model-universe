import { notFound } from 'next/navigation';
import { SignUpPage } from '@/features/session/pages/sign-up-page';
import { isLocale } from '@/i18n/config';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('signUp');

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return <SignUpPage locale={locale} />;
}
