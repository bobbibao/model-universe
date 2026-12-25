import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SaleEventView } from '@/features/sales/components/sale-event-view';
import { getSaleEvent } from '@/features/sales/data';
import { isLocale } from '@/i18n/config';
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
  return <SaleEventView event={event} />;
}
