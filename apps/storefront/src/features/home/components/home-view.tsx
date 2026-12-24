import { Badge, Icon } from '@mu/ui';
import { getFilterChoices, listFeaturedProducts, listProducts, type ProductListQuery } from '@/features/catalog/data';
import { toProductCardData } from '@/features/catalog/product-card';
import { GUIDES } from '@/features/guides/data';
import { getPromotions } from '@/features/promotions/data';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { HomeReviews } from '@/features/reviews/components/home-reviews';
import { listLatestReviews } from '@/features/reviews/data';
import { SaleEventSection } from '@/features/sales/components/sale-event-section';
import { listSaleEvents } from '@/features/sales/data';
import { COLLECTOR_SERVICES, serviceFact } from '@/features/services/data';
import { isEnglish, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { vouchersOfToday } from '../data';
import { HomeBannersIsland } from '../islands/home-banners.island';
import { HomeOffersIsland } from '../islands/home-offers.island';
import { ProductShelfIsland } from '../islands/product-shelf.island';
import { bannerSlides } from './banner-slides';

export interface IHomeViewProps {
  readonly locale: Locale;
}

const SHELF = 12;
const SALE_PRODUCTS = 4;
const GOOD_PRICE_VND = 1_000_000;

/** The page has enough to say without the catalog, so a failure of the API does not take it down. */
const shelfOf = (query: ProductListQuery) =>
  listProducts({ isInStock: 'true', perPage: SHELF, ...query })
    .then(({ items }) => items.map(toProductCardData))
    .catch(() => []);

export const HomeView = async ({ locale }: IHomeViewProps) => {
  const [featured, promotions, [sale], bestSellers, newest, goodPrices, brands, reviews] = await Promise.all([
    listFeaturedProducts().catch(() => []),
    getPromotions().catch(() => null),
    listSaleEvents().catch(() => []),
    shelfOf({ sort: 'best_selling' }),
    shelfOf({ sort: 'newest' }),
    shelfOf({ sort: 'best_selling', maxListPriceVnd: GOOD_PRICE_VND }),
    getFilterChoices()
      .then(({ brandNames }) => brandNames)
      .catch(() => []),
    listLatestReviews().catch(() => []),
  ]);
  const tHome = textsFor(locale, 'home');
  const tExperience = textsFor(locale, 'experience');
  const t = textsFor(locale, 'homePage');
  const saleHref = sale && `/su-kien/${String(sale.id)}`;
  const shelf = { locale, moreLabel: t('seeAll') };

  return (
    <div className="pb-16">
      <HomeBannersIsland locale={locale} label={t('highlights')} slides={bannerSlides(locale, featured, sale)} />
      <PageTexts locale={locale} namespaces={['homeOffers', 'promotions', 'refusals', 'tiers', 'voucherTerms']}>
        <HomeOffersIsland vouchers={promotions ? vouchersOfToday(promotions) : []} saleHref={saleHref} />
      </PageTexts>
      {sale ? (
        <div className="mu-wrap pt-4">
          <SaleEventSection
            locale={locale}
            event={sale}
            renderedAt={new Date().toISOString()}
            href={saleHref}
            limit={SALE_PRODUCTS}
          />
        </div>
      ) : null}
      <PageTexts locale={locale} namespaces={['recommendations']}>
        <RecommendationsIsland surface="home" className="mu-wrap pt-14" />
      </PageTexts>
      <ProductShelfIsland
        {...shelf}
        title={t('bestSellers')}
        note={t('bestSellersNote')}
        moreHref="/cua-hang?sort=best_selling"
        products={bestSellers}
        isRanked
      />
      <HomeReviews locale={locale} reviews={reviews} />

      {brands.length > 0 ? (
        <section className="mu-wrap pt-16" aria-labelledby="home-brands-title">
          <h2 id="home-brands-title" className="mb-5 text-title-md font-semibold text-navy-950">
            {tHome('gradeTitle')}
          </h2>
          <nav aria-labelledby="home-brands-title" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {brands.map((brand) => (
              <Link
                key={brand}
                href={`/cua-hang?brand=${encodeURIComponent(brand)}`}
                className="group flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-4 shadow-mu-sm transition-all hover:border-brand hover:shadow-mu-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <strong className="font-semibold wrap-anywhere text-navy-950 group-hover:text-brand">{brand}</strong>
                <span className="mt-2 text-xs text-muted">{t('browseBrand')}</span>
              </Link>
            ))}
          </nav>
        </section>
      ) : null}

      <ProductShelfIsland
        {...shelf}
        title={t('newest')}
        note={t('newestNote')}
        moreHref="/cua-hang?sort=newest"
        products={newest}
      />
      <ProductShelfIsland
        {...shelf}
        title={t('under')}
        note={t('underNote')}
        moreHref={`/cua-hang?maxPrice=${String(GOOD_PRICE_VND)}`}
        products={goodPrices}
      />

      <section className="mu-wrap pt-16" aria-labelledby="home-services-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <h2 id="home-services-title" className="text-title-md font-semibold text-navy-950">
            {tExperience('servicesTitle')}
          </h2>
          <Link
            href="/services"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <span>{tExperience('allServices')}</span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {COLLECTOR_SERVICES.slice(0, 3).map((service, index) => (
            <Link
              key={service.key}
              href={service.route}
              className="group flex flex-col justify-between rounded-card bg-navy-950 p-6 text-cream transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-brand-glow">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <Icon name={service.iconName} size={18} className="text-gold" />
                </div>
                <h3 className="mt-4 text-title-xsm font-semibold text-white">
                  {tExperience(`serviceNames.${service.key}`)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-navy-300">
                  {tExperience(`serviceSummary.${service.key}`)}
                </p>
                <p className="mt-4 text-sm font-medium text-gold">{serviceFact(locale, service.key)}</p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand-glow">
                <span>{t('learnMore')}</span>
                <Icon name="arrow" size={15} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Written in Vietnamese only. */}
      {isEnglish(locale) ? null : (
        <section className="mu-wrap pt-16" aria-labelledby="home-guides-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <h2 id="home-guides-title" className="text-title-md font-semibold text-navy-950">
              {t('guides')}
            </h2>
            <Link
              href="/huong-dan"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
            >
              <span>{t('allGuides')}</span>
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {GUIDES.slice(0, 3).map((guide) => (
              <Link
                key={guide.slug}
                href={`/huong-dan/${guide.slug}`}
                className="group flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm transition-all hover:border-brand hover:shadow-mu-md"
              >
                <div>
                  <Badge tone="brand" appearance="soft" size="sm">
                    {guide.updated.split('-').reverse().join('/')}
                  </Badge>
                  <h3 className="mt-3 text-base font-semibold text-navy-950 group-hover:text-brand">{guide.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">{guide.description}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand">
                  <span>{t('readOn')}</span>
                  <Icon name="arrow" size={15} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
