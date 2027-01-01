import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { AuthCard } from '../components/auth-card';
import { type ISignInFormProps, SignInForm } from '../components/sign-in-form';

export interface ISignInPageProps extends ISignInFormProps {
  readonly locale: Locale;
}

export const SignInPage = ({ locale, ...form }: ISignInPageProps) => {
  const t = textsFor(locale, 'signIn');
  return (
    <PageTexts locale={locale} namespaces={['refusals', 'signIn']}>
      <AuthCard title={t('title')} intro={t('intro')}>
        <SignInForm {...form} />
      </AuthCard>
    </PageTexts>
  );
};
