import type { ReactNode } from 'react';
import { UnreadNoticesProvider } from '@/features/notices/islands/unread-notices.island';
import type { Locale } from '@/i18n/config';
import { type IPageTextsProps, PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/env';
import { AccountGateIsland } from '../islands/account-gate.island';
import { AccountNavIsland } from '../islands/account-nav.island';

export interface IAccountPageViewProps {
  readonly locale: Locale;
  /** The texts of one page that the other pages of the account do not need. */
  readonly namespaces?: IPageTextsProps['namespaces'];
  readonly children: ReactNode;
}

/** What the pages of an account share: the heading, the links between them and the check that somebody is signed in. */
export const AccountPageView = ({ locale, namespaces = [], children }: IAccountPageViewProps) => {
  const t = textsFor(locale, 'account');

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        'account',
        'addressPicker',
        'addresses',
        'membership',
        'passwordReset',
        'refusals',
        'signIn',
        'tiers',
        ...namespaces,
      ]}
    >
      <UnreadNoticesProvider>
        <div className="mu-wrap py-8 sm:py-12">
          <header>
            <p className="text-xs font-semibold tracking-wider text-brand uppercase">{t('eyebrow')}</p>
            <h1 className="mt-2 text-title-md font-semibold tracking-tight text-navy-950 sm:text-title-lg">
              {t('title')}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{t('intro')}</p>
            <AccountNavIsland hasAssistant={getStorefrontEnv().hasAssistant} />
          </header>
          <div className="mt-8">
            <AccountGateIsland>{children}</AccountGateIsland>
          </div>
        </div>
      </UnreadNoticesProvider>
    </PageTexts>
  );
};
