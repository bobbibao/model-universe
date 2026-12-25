import { Breadcrumb, Button, EmptyState } from '@mu/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SaleEventSection } from '@/features/sales/components/sale-event-section';
import { getSaleEvent } from '@/features/sales/data';
import { isLocale, localizePath } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { getSiteUrl } from '@/lib/env';
import { pageMetadata } from '@/seo/metadata';

/** Prices and stock are those of the moment. */
export const dynamic = 'force-dynamic';

interface ISaleEventPageProps {
  readonly params: Promise<{ readonly locale: string; readonly id: string }>;
}

export async function generateMetadata({ params }: ISaleEventPageProps): Promise<Metadata> {
  const { locale, id } = await params;
  const event = await getSaleEvent(id);
  if (!event) notFound();
  const t = textsFor(locale, 'pages.saleEvent');
  return pageMetadata(getSiteUrl(), {
    locale,
    path: `/su-kien/${String(event.id)}`,
    title: event.title,
    description: event.description || t('description'),
    // The page ends with its event.
    isNoIndex: true,
  });
}

export default async function SaleEventPage({ params }: ISaleEventPageProps) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const event = await getSaleEvent(id);
  if (!event) notFound();
  const t = textsFor(locale, 'pages.saleEvent');
  const tCrumb = textsFor(locale, 'crumbs');

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[
          { label: tCrumb('home'), href: localizePath(locale, '/') },
          { label: tCrumb('deals'), href: localizePath(locale, '/uu-dai') },
          { label: event.title },
        ]}
      />
      {event.status === 'ended' ? (
        <div className="mt-10">
          <h1 className="text-center text-title-lg font-semibold text-navy-950">{event.title}</h1>
          <EmptyState
            iconName="clock"
            title={t('ended')}
            action={
              <Button asChild>
                <Link href="/uu-dai">{t('currentOffers')}</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <SaleEventSection locale={locale} event={event} renderedAt={new Date().toISOString()} />
      )}
    </div>
  );
}
