import { notFound } from 'next/navigation';
import { AuthCard } from '@/features/session/components/auth-card';
import { ForgotPasswordFormIsland } from '@/features/session/islands/forgot-password-form.island';
import { isLocale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { firstOf, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IForgotPasswordPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('forgotPassword');

export default async function ForgotPasswordPage({ params, searchParams }: IForgotPasswordPageProps) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'passwordReset');

  return (
    <PageTexts locale={locale} namespaces={['passwordReset', 'refusals', 'signIn']}>
      <AuthCard title={t('forgotTitle')} intro={t('forgotIntro')}>
        <ForgotPasswordFormIsland email={firstOf(search.email) ?? ''} />
        <p className="mt-6 text-center text-sm">
          <Link href="/auth/signin" className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline">
            {t('backToSignIn')}
          </Link>
        </p>
      </AuthCard>
    </PageTexts>
  );
}
