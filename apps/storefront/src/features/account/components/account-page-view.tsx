import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/config';
import { type IPageTextsProps, PageTexts } from '@/i18n/page-texts';
import { AccountGate } from './account-gate';

export interface IAccountPageViewProps {
  readonly locale: Locale;
  /** The texts of one page that the other pages of the account do not need. */
  readonly namespaces?: IPageTextsProps['namespaces'];
  readonly children: ReactNode;
}

/** What the pages of an account share: their texts and the check that somebody is signed in. */
export const AccountPageView = ({ locale, namespaces = [], children }: IAccountPageViewProps) => {
  return (
    <PageTexts locale={locale} namespaces={['account', 'passwordReset', 'refusals', 'signIn', 'tiers', ...namespaces]}>
      <AccountGate>{children}</AccountGate>
    </PageTexts>
  );
};
