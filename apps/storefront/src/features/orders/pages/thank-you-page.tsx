import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { type IThankYouProps, ThankYou } from '../components/thank-you';

export interface IThankYouPageProps extends IThankYouProps {
  readonly locale: Locale;
}

export const ThankYouPage = ({ locale, ...placed }: IThankYouPageProps) => (
  <PageTexts
    locale={locale}
    namespaces={['checkout', 'checkoutPayment', 'fulfillment', 'meeting', 'purchases', 'refusals', 'tiers', 'unboxing']}
  >
    <div className="thanks-page">
      <ThankYou {...placed} />
    </div>
  </PageTexts>
);
