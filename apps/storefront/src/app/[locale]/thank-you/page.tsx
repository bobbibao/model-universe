import { notFound } from 'next/navigation';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { ThankYouIsland } from '@/features/orders/islands/thank-you.island';
import { isLocale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { idParam, type PageSearchParams } from '@/lib/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IThankYouPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('thankYou');

/** Where a placed order and the payment page lead; the server names it in the payment link. */
export default async function ThankYouPage({ params, searchParams }: IThankYouPageProps) {
  const [{ locale }, { orderId, session, payment }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return (
    <PageTexts locale={locale} namespaces={['account', 'orders', 'payment', 'refusals', 'visit']}>
      <div className="mu-wrap py-8 sm:py-12">
        <AccountGateIsland>
          <ThankYouIsland orderId={idParam(orderId)} sessionId={idParam(session)} hasGivenUp={payment === 'cancel'} />
        </AccountGateIsland>
      </div>
    </PageTexts>
  );
}
