import { notFound } from 'next/navigation';
import { AuthCard } from '@/features/session/components/auth-card';
import { SignUpFormIsland } from '@/features/session/islands/sign-up-form.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('signUp');

export default async function SignUpPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={['refusals', 'signIn', 'signUp']}>
      <AuthCard title={textsFor(locale, 'signUp')('title')}>
        <SignUpFormIsland />
      </AuthCard>
    </PageTexts>
  );
}
