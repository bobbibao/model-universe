import type { SaleEvent } from '@/features/sales/data';
import { SaleShelfIsland } from '@/features/sales/islands/sale-shelf.island';
import type { IShowcasePhoto } from '@/features/showcase/showcase-photos';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { PromotionsIsland } from '../islands/promotions.island';
import type { Promotions } from '../promotions';
import { PromotionsHero } from './promotions-hero';

export interface IDealsViewProps {
  readonly locale: Locale;
  /** `null` while the shop cannot tell them. */
  readonly promotions: Promotions | null;
  /** The sales that run now. */
  readonly events: readonly SaleEvent[];
  readonly renderedAt: string;
  /** A photo of the shop beside the way to sign in. */
  readonly photo?: IShowcasePhoto | undefined;
}

export const DealsView = ({ locale, promotions, events, renderedAt, photo }: IDealsViewProps) => (
  <>
    <PageTexts locale={locale} namespaces={['member', 'promotions', 'refusals', 'tiers', 'voucherTerms']}>
      {promotions ? (
        <PromotionsIsland promotions={promotions} photo={photo} />
      ) : (
        <div className="promo-screen">
          <PromotionsHero />
        </div>
      )}
    </PageTexts>
    <div id="sale">
      <SaleShelfIsland events={events} renderedAt={renderedAt} isFull />
    </div>
  </>
);
