import { notFound } from 'next/navigation';
import { ResetPasswordPage } from '@/features/session/pages/reset-password-page';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

/** The link of the email carries a token, so this address goes to no other site. */
export const generateMetadata = localizedPrivateMetadata('resetPassword', { referrer: 'no-referrer' });

export default async function Page({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={['passwordReset', 'refusals', 'signIn']}>
      <ResetPasswordPage />
    </PageTexts>
  );
}
