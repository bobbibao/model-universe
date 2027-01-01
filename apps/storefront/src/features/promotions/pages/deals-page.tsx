import type { SaleEvent } from '@/features/sales/utils/data';
import { SaleShelf } from '@/features/sales/components/sale-shelf';
import type { IShowcasePhoto } from '@/features/showcase/utils/showcase-photos';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { PromotionsSection } from '../components/promotions-section';
import type { Promotions } from '../utils/promotions';
import { PromotionsHero } from '../components/promotions-hero';

export interface IDealsPageProps {
  readonly locale: Locale;
  /** `null` while the shop cannot tell them. */
  readonly promotions: Promotions | null;
  /** The sales that run now. */
  readonly events: readonly SaleEvent[];
  readonly renderedAt: string;
  /** A photo of the shop beside the way to sign in. */
  readonly photo?: IShowcasePhoto | undefined;
}

export const DealsPage = ({ locale, promotions, events, renderedAt, photo }: IDealsPageProps) => (
  <>
    <PageTexts locale={locale} namespaces={['member', 'promotions', 'refusals', 'tiers', 'voucherTerms']}>
      {promotions ? (
        <PromotionsSection promotions={promotions} photo={photo} />
      ) : (
        <div className="promo-screen">
          <PromotionsHero hasAnchors={false} />
          <div className="promo-page">
            <p role="alert" className="promo-empty">
              {textsFor(locale, 'promotions')('loadFailed')}
            </p>
          </div>
        </div>
      )}
    </PageTexts>
    <div id="sale">
      <SaleShelf events={events} renderedAt={renderedAt} isFull />
    </div>
  </>
);
