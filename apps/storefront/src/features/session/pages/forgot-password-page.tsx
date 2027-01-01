import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { AuthCard } from '../components/auth-card';
import { ForgotPasswordForm } from '../components/forgot-password-form';

export interface IForgotPasswordPageProps {
  readonly locale: Locale;
  readonly email: string;
}

export const ForgotPasswordPage = ({ locale, email }: IForgotPasswordPageProps) => {
  const t = textsFor(locale, 'passwordReset');
  return (
    <PageTexts locale={locale} namespaces={['passwordReset', 'refusals', 'signIn']}>
      <AuthCard title={t('forgotTitle')} intro={t('forgotIntro')}>
        <ForgotPasswordForm email={email} />
        <p className="mt-6 text-center text-sm">
          <Link href="/auth/signin" className="-my-3 inline-block py-3 font-medium text-brand-hover hover:underline">
            {t('backToSignIn')}
          </Link>
        </p>
      </AuthCard>
    </PageTexts>
  );
};
