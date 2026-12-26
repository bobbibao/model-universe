import { notFound } from 'next/navigation';
import { ThankYouPage } from '@/features/orders/pages/thank-you-page';
import { isLocale } from '@/i18n/config';
import { idParam, type PageSearchParams } from '@/lib/utils/search-params';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface IThankYouPageProps {
  readonly params: Promise<{ readonly locale: string }>;
  readonly searchParams: Promise<PageSearchParams>;
}

export const generateMetadata = localizedPrivateMetadata('thankYou');

/** Where a placed order and the payment page lead; the server names it in the payment link. */
export default async function Page({ params, searchParams }: IThankYouPageProps) {
  const [{ locale }, { orderId, session, payment }] = await Promise.all([params, searchParams]);
  if (!isLocale(locale)) notFound();

  return (
    <ThankYouPage
      locale={locale}
      orderId={idParam(orderId)}
      sessionId={idParam(session)}
      outcome={typeof payment === 'string' ? payment : undefined}
    />
  );
}
