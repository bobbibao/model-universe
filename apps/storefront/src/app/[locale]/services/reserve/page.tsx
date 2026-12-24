import { Button, Icon } from '@mu/ui';
import { notFound } from 'next/navigation';
import { ServiceDetailView } from '@/features/services/components/service-detail-view';
import { isLocale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('holds');

/** A hold starts on the page of a product. */
export default async function ReservePage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'holds');

  return (
    <ServiceDetailView locale={locale} serviceKey="reserve">
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/cua-hang">
            <Icon name="search" size={16} />
            {t('findModel')}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/reservations">{t('myHolds')}</Link>
        </Button>
      </div>
    </ServiceDetailView>
  );
}
