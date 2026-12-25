import { Badge, Breadcrumb } from '@mu/ui';
import { SaleEventSection } from '@/features/sales/components/sale-event-section';
import type { SaleEvent } from '@/features/sales/data';
import { localizePath, type Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { PromotionsIsland } from '../islands/promotions.island';
import type { Promotions } from '../promotions';

const SECTIONS = ['vouchers', 'daily', 'missions', 'tiers'] as const;

export interface IDealsViewProps {
  readonly locale: Locale;
  /** `null` while the shop cannot tell them. */
  readonly promotions: Promotions | null;
  /** The sales that run now. */
  readonly events: readonly SaleEvent[];
  readonly renderedAt: string;
}

export const DealsView = ({ locale, promotions, events, renderedAt }: IDealsViewProps) => {
  const t = textsFor(locale, 'deals');
  const tPromotions = textsFor(locale, 'promotions');
  const tCrumb = textsFor(locale, 'crumbs');

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        ariaLabel={tCrumb('label')}
        items={[{ label: tCrumb('home'), href: localizePath(locale, '/') }, { label: tCrumb('deals') }]}
        className="mb-5"
      />

      <section className="rounded-panel bg-navy-950 p-7 text-cream sm:p-10">
        <Badge tone="gold" appearance="soft" size="sm">
          {t('badge')}
        </Badge>
        <h1 className="mt-4 text-title-xl font-semibold text-white">{t('title')}</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-navy-300">{tPromotions('intro')}</p>
        {promotions ? (
          <nav aria-label={tPromotions('sections')} className="mt-6 flex flex-wrap gap-2">
            {SECTIONS.map((section) => (
              <a
                key={section}
                href={`#${section}`}
                className="inline-flex min-h-11 items-center rounded-control border border-white/15 px-4 text-sm font-medium text-cream transition-colors hover:border-brand-glow hover:text-white"
              >
                {tPromotions(`nav.${section}`)}
              </a>
            ))}
          </nav>
        ) : null}
      </section>

      {promotions ? (
        <PageTexts locale={locale} namespaces={['promotions', 'refusals', 'tiers', 'voucherTerms']}>
          <PromotionsIsland promotions={promotions} />
        </PageTexts>
      ) : null}

      <div id="sale" className="scroll-mt-8">
        {events.map((event) => (
          <SaleEventSection
            key={event.id}
            locale={locale}
            event={event}
            renderedAt={renderedAt}
            href={`/su-kien/${String(event.id)}`}
          />
        ))}
      </div>
    </div>
  );
};
