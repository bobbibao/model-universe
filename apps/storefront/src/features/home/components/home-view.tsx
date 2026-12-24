import { Badge, Icon } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import { type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { getPublicCategories, isIndexableCategory, listFeaturedProducts, listProducts } from '@/features/catalog/data';
import { toProductCardData } from '@/features/catalog/product-card';
import { GUIDES } from '@/features/guides/data';
import { HomeReviews } from '@/features/reviews/components/home-reviews';
import { listLatestReviews } from '@/features/reviews/data';
import { COLLECTOR_SERVICES } from '@/features/services/data';
import { getHomeBannerSlides } from '../data';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { PageTexts } from '@/i18n/page-texts';
import { HomeShowcaseIsland } from '../islands/home-showcase.island';

export interface IHomeViewProps {
  readonly locale: Locale;
}

const BEST_SELLERS = 12;

export const HomeView = async ({ locale }: IHomeViewProps) => {
  const [tHome, tExperience, featured, sellers, categories, reviews] = await Promise.all([
    getTranslations({ locale, namespace: 'home' }),
    getTranslations({ locale, namespace: 'experience' }),
    // The page has enough to say without the catalog, so a failure of the API does not take it down.
    listFeaturedProducts().catch(() => []),
    listProducts({ isInStock: 'true', sort: 'best_selling', perPage: BEST_SELLERS })
      .then(({ items }) => items)
      .catch(() => []),
    getPublicCategories().catch(() => []),
    listLatestReviews().catch(() => []),
  ]);
  const t = textsFor(locale, 'homePage');

  const slides = getHomeBannerSlides(
    locale,
    {
      heroTitle: tHome('heroTitle'),
      heroLead: tHome('heroLead'),
      heroPrimary: tHome('heroPrimary'),
      heroSecondary: tHome('heroSecondary'),
    },
    featured,
  );

  return (
    <div className="pb-16">
      <HomeShowcaseIsland
        locale={locale}
        bannerLabel={t('highlights')}
        slides={slides}
        bestSellersTitle={t('bestSellers')}
        bestSellersNote={t('bestSellersNote')}
        seeAllLabel={t('seeAll')}
        products={sellers.map(toProductCardData)}
      >
        <PageTexts locale={locale} namespaces={['recommendations']}>
          <RecommendationsIsland surface="home" className="mu-wrap pt-14" />
        </PageTexts>
      </HomeShowcaseIsland>

      <section className="mu-wrap pt-16" aria-labelledby="home-categories-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <h2 id="home-categories-heading" className="text-title-md font-semibold text-navy-950">
            {tHome('gradeTitle')}
          </h2>
          <Link
            href="/cua-hang"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <span>{t('allCategories')}</span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <nav aria-label={tHome('gradeTitle')} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.filter(isIndexableCategory).map((category) => (
            <Link
              key={category.slug}
              href={`/cua-hang/${category.slug}`}
              className="group flex flex-col justify-between rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm transition-all hover:border-brand hover:shadow-mu-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <strong className="text-base font-semibold text-navy-950 group-hover:text-brand">{category.name}</strong>
              <span className="mt-2 text-xs text-muted">{t('kitCount', { count: category.productCount })}</span>
            </Link>
          ))}
        </nav>
      </section>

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
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand-glow">
                <span>{t('learnMore')}</span>
                <Icon name="arrow" size={15} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <HomeReviews locale={locale} reviews={reviews} />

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
    </div>
  );
};
