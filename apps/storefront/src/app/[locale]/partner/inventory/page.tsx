import { Breadcrumb, Skeleton } from '@mu/ui';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PartnerInventoryIsland } from '@/features/partner/islands/partner-inventory.island';
import { isLocale, localizePath } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('partnerListings');

export default async function PartnerInventoryPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'partnerListings');
  const tCrumb = textsFor(locale, 'crumbs');

  return (
    <div className="mu-wrap py-8 sm:py-12">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[
          { label: tCrumb('home'), href: localizePath(locale, '/') },
          { label: t('verification'), href: localizePath(locale, '/services/partner') },
          { label: t('title') },
        ]}
        className="mb-4"
      />
      <header className="mb-8 max-w-3xl">
        <h1 className="text-title-md font-semibold tracking-tight text-navy-950 sm:text-title-lg">{t('title')}</h1>
        <p className="mt-3 leading-7 text-ink">{t('intro')}</p>
      </header>
      <PageTexts
        locale={locale}
        namespaces={['account', 'partnerGuarantee', 'partnerListings', 'payment', 'refusals', 'requests']}
      >
        <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
          <PartnerInventoryIsland />
        </Suspense>
      </PageTexts>
    </div>
  );
}
