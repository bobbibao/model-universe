import {
  FEATURED_PRODUCT_COUNT,
  getProductFilters,
  listProducts,
  mergeFeaturedProducts,
  type ProductListQuery,
} from '@/features/catalog/utils/data';
import { toProductCardData } from '@/features/catalog/utils/product-card';
import { getFreeShipping, getPromotions } from '@/features/promotions/utils/data';
import { RecommendationShelf } from '@/features/recommendations/components/recommendation-shelf';
import { HomeReviews } from '@/features/reviews/components/home-reviews';
import { listLatestReviews } from '@/features/reviews/utils/data';
import { listSaleEvents } from '@/features/sales/utils/data';
import { SaleShelf } from '@/features/sales/components/sale-shelf';
import { ServiceIndex } from '@/features/services/components/service-index';
import { COLLECTOR_SERVICES } from '@/features/services/utils/services';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/shop/env';
import { bannerPhotos, salePhotos, shopPhotos, vouchersOfToday } from '../utils/data';
import { HomeBanners } from '../components/home-banners';
import { HomeOffers } from '../components/home-offers';
import { ProductShelf } from '../components/product-shelf';
import { RecentShelf } from '../components/recent-shelf';
import { AnnouncementTicker } from '../components/announcement-ticker';

export interface IHomePageProps {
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
export const HomePage = async ({ locale }: IHomePageProps) => {
  const [featuredPicked, promotions, events, bestSellerItems, newest, goodPrices, brands, reviews, freeShipping] =
    await Promise.all([
      listProducts({ isFeatured: 'true', sort: 'newest', perPage: FEATURED_PRODUCT_COUNT })
        .then(({ items }) => items)
        .catch(() => []),
      getPromotions().catch(() => null),
      listSaleEvents().catch(() => []),
      listProducts({ isInStock: 'true', perPage: SHELF, sort: 'best_selling' })
        .then(({ items }) => items)
        .catch(() => []),
      shelfOf({ sort: 'newest' }),
      shelfOf({ sort: 'best_selling', maxListPriceVnd: GOOD_PRICE_VND }),
      getProductFilters()
        .then(({ brandNames }) => brandNames)
        .catch(() => []),
      listLatestReviews().catch(() => []),
      getFreeShipping(),
    ]);
  const featured = mergeFeaturedProducts(featuredPicked, bestSellerItems);
  const bestSellers = bestSellerItems.map(toProductCardData);
  const tHome = textsFor(locale, 'home');
  const tExperience = textsFor(locale, 'experience');
  const t = textsFor(locale, 'homePage');
  const [event] = events;
  const saleHref = event && `/su-kien/${String(event.id)}`;

  return (
    <>
      <AnnouncementTicker locale={locale} freeShipping={freeShipping} />
      <PageTexts
        locale={locale}
        namespaces={['home', 'homePromotions', 'promotions', 'refusals', 'tiers', 'voucherTerms']}
      >
        <section className="home-promos mu-wrap">
          <HomeBanners
            sale={event && saleHref !== undefined ? { ...event, href: saleHref } : undefined}
            freeShipping={freeShipping}
            photos={{
              shop: shopPhotos(featured, getStorefrontEnv().mediaUrl),
              sale: salePhotos(event?.products ?? [], featured),
              vouchers: bannerPhotos(featured, 3),
              freeship: bannerPhotos(featured, 6),
              member: bannerPhotos(featured, 9),
            }}
          />
          <HomeOffers vouchers={promotions ? vouchersOfToday(promotions) : []} saleHref={saleHref} />
        </section>
      </PageTexts>
      <SaleShelf events={events} renderedAt={new Date().toISOString()} />
      <PageTexts locale={locale} namespaces={['recommendations']}>
        <RecommendationShelf surface="home" />
      </PageTexts>
      <ProductShelf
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
      <ProductShelf
        tone="new"
        title={t('newest')}
        note={t('newestNote')}
        moreHref="/cua-hang?sort=newest"
        products={newest}
      />
      <ProductShelf
        tone="deal"
        title={t('under')}
        note={t('underNote')}
        moreHref={`/cua-hang?maxPrice=${String(GOOD_PRICE_VND)}`}
        products={goodPrices}
      />
      <RecentShelf title={t('recent')} note={t('recentNote')} />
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
