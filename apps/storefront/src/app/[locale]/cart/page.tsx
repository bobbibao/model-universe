import { Breadcrumb } from '@mu/ui';
import { notFound } from 'next/navigation';
import { BagIsland } from '@/features/checkout/islands/bag.island';
import { isLocale, localizePath } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { localizedPrivateMetadata } from '@/seo/metadata';

interface ILocalePageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export const generateMetadata = localizedPrivateMetadata('bag');

export default async function CartPage({ params }: ILocalePageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = textsFor(locale, 'bag');

  return (
    <PageTexts
      locale={locale}
      namespaces={[
        'addressPicker',
        'addresses',
        'bag',
        'checkout',
        'payment',
        'recommendations',
        'refusals',
        'tiers',
        'visit',
      ]}
    >
      <BagIsland
        header={
          <>
            <Breadcrumb
              ariaLabel={textsFor(locale, 'crumbs')('label')}
              items={[
                { label: textsFor(locale, 'crumbs')('home'), href: localizePath(locale, '/') },
                { label: t('title') },
              ]}
              className="mb-4"
            />
            <h1 className="text-title-md font-semibold tracking-tight text-navy-950 sm:text-title-lg">{t('title')}</h1>
          </>
        }
      />
    </PageTexts>
  );
}
