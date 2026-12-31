import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { AuthCard } from '../components/auth-card';
import { SignUpForm } from '../components/sign-up-form';

export const SignUpPage = ({ locale, referralCode }: { readonly locale: Locale; readonly referralCode: string }) => (
  <PageTexts locale={locale} namespaces={['refusals', 'signIn', 'signUp']}>
    <AuthCard title={textsFor(locale, 'signUp')('title')}>
      <SignUpForm referralCode={referralCode} />
    </AuthCard>
  </PageTexts>
);
