import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { Suspense } from 'react';
import { PartnerInventoryIsland } from '../islands/partner-inventory.island';

/** The page where sellers keep what they sell in the shop. */
export const InventoryView = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'partnerListings');
  const tCommon = textsFor(locale, 'common');
  const guest = (
    <Link href="/auth/signin?redirect=%2Fpartner%2Finventory" className="mu-button mt-6">
      {tCommon('signIn')}
    </Link>
  );
  return (
    <PageTexts locale={locale} namespaces={['common', 'partnerGuarantee', 'partnerListings', 'refusals', 'requests']}>
      <section className="mu-wrap mu-section partner-inventory">
        <p className="mu-eyebrow">{t('eyebrow')}</p>
        <h1 className="mu-heading">{t('title')}</h1>
        <p className="mu-note partner-inventory-intro">{t('intro')}</p>
        <Suspense fallback={guest}>
          <PartnerInventoryIsland guest={guest} />
        </Suspense>
      </section>
    </PageTexts>
  );
};
