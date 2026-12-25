import { getFilterChoices, listFeaturedProducts, listProducts, type ProductListQuery } from '@/features/catalog/data';
import { toProductCardData } from '@/features/catalog/product-card';
import { getPromotions } from '@/features/promotions/data';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { HomeReviews } from '@/features/reviews/components/home-reviews';
import { listLatestReviews } from '@/features/reviews/data';
import { listSaleEvents } from '@/features/sales/data';
import { SaleShelfIsland } from '@/features/sales/islands/sale-shelf.island';
import { ServiceIndex } from '@/features/services/components/service-index';
import { COLLECTOR_SERVICES } from '@/features/services/services';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/env';
import { bannerPhotos, salePhotos, shopPhotos, vouchersOfToday } from '../data';
import { HomeBannersIsland } from '../islands/home-banners.island';
import { HomeOffersIsland } from '../islands/home-offers.island';
import { ProductShelfIsland } from '../islands/product-shelf.island';
import { RecentShelfIsland } from '../islands/recent-shelf.island';
import { AnnouncementTicker } from './announcement-ticker';

export interface IHomeViewProps {
  readonly locale: Locale;
}

const SHELF = 12;
const SERVICES = 3;
const GOOD_PRICE_VND = 1_000_000;

/** The page has enough to say without the catalog, so a failure of the API does not take it down. */
const shelfOf = (query: ProductListQuery) =>
  listProducts({ isInStock: 'true', perPage: SHELF, ...query })
    .then(({ items }) => items.map(toProductCardData))
    .catch(() => []);

/** In the order in which a shopper decides: what is sold, the offers, what others buy and say, then what is new. */
export const HomeView = async ({ locale }: IHomeViewProps) => {
  const [featured, promotions, events, bestSellers, newest, goodPrices, brands, reviews] = await Promise.all([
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
  const [event] = events;
  const saleHref = event && `/su-kien/${String(event.id)}`;

  return (
    <>
      <AnnouncementTicker locale={locale} />
      <PageTexts
        locale={locale}
        namespaces={['home', 'homePromotions', 'promotions', 'refusals', 'tiers', 'voucherTerms']}
      >
        <section className="home-promos mu-wrap">
          <HomeBannersIsland
            sale={event && saleHref !== undefined ? { ...event, href: saleHref } : undefined}
            photos={{
              shop: shopPhotos(featured, getStorefrontEnv().mediaUrl),
              sale: salePhotos(event?.products ?? [], featured),
              vouchers: bannerPhotos(featured, 3),
              freeship: bannerPhotos(featured, 6),
              member: bannerPhotos(featured, 9),
            }}
          />
          <HomeOffersIsland vouchers={promotions ? vouchersOfToday(promotions) : []} saleHref={saleHref} />
        </section>
      </PageTexts>
      <SaleShelfIsland events={events} renderedAt={new Date().toISOString()} />
      <PageTexts locale={locale} namespaces={['recommendations']}>
        <RecommendationsIsland surface="home" />
      </PageTexts>
      <ProductShelfIsland
        isRanked
        tone="hot"
        title={t('bestSellers')}
        note={t('bestSellersNote')}
        moreHref="/cua-hang?sort=best_selling"
        products={bestSellers}
      />
      <HomeReviews locale={locale} reviews={reviews} />
      {brands.length > 0 ? (
        <section className="mu-wrap home-grades">
          <h2>{tHome('gradeTitle')}</h2>
          <nav>
            {brands.map((brand) => (
              <Link href={`/cua-hang?brand=${encodeURIComponent(brand)}`} key={brand} className="home-grade">
                <strong>{brand}</strong>
                <small>{t('browseBrand')}</small>
              </Link>
            ))}
          </nav>
        </section>
      ) : null}
      <ProductShelfIsland
        tone="new"
        title={t('newest')}
        note={t('newestNote')}
        moreHref="/cua-hang?sort=newest"
        products={newest}
      />
      <ProductShelfIsland
        tone="deal"
        title={t('under')}
        note={t('underNote')}
        moreHref={`/cua-hang?maxPrice=${String(GOOD_PRICE_VND)}`}
        products={goodPrices}
      />
      <RecentShelfIsland title={t('recent')} note={t('recentNote')} />
      <section className="mu-wrap mu-section sv-home" aria-labelledby="home-services-title">
        <header className="sv-section-head">
          <h2 id="home-services-title">{tExperience('servicesTitle')}</h2>
          <Link href="/services" className="sv-more">
            {tExperience('allServices')} →
          </Link>
        </header>
        <ServiceIndex locale={locale} services={COLLECTOR_SERVICES.slice(0, SERVICES)} />
      </section>
    </>
  );
};
