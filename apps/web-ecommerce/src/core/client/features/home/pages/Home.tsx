'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import SaleShelf from '@/core/client/features/sales/SaleShelf';
import HomePromotions from '@/core/client/features/promotions/HomePromotions';
import AnnouncementTicker from '../components/AnnouncementTicker';
import ProductRail from '../components/ProductRail';
import HomeReviews from '../components/HomeReviews';
import type { PublicReview } from '@/shared/public-reviews';
import Link from '@/i18n/navigation';
import type { ProductSummary } from '@/shared/types/product';
import { collectorServices, ServiceIndex } from '@/components/Services/ServiceExperience';
import { readRecentlyViewed } from '@/shared/client/recentlyViewed';
import ProductApi from '@/core/client/api/Product';
import SmartRecommendationRail from '@/core/client/features/recommendations/components/SmartRecommendationRail';

// The home page in the order a shopper decides: the promise bar, the banner (what the shop sells, then today's
// offers), the offer links and vouchers, the live sale, what others buy most, what buyers say, a quick way in by brand, what is new,
// good prices, what this visitor looked at, then the shop's services.
const Home = ({ initialProducts, reviews = [] }: { initialProducts?: ProductSummary[]; reviews?: PublicReview[] }) => {
  const t = useTranslations('home');
  const experience = useTranslations('experience');
  const en = useLocale() === 'en';
  const [recent, setRecent] = useState<ProductSummary[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  useEffect(() => setRecent(readRecentlyViewed()), []);
  useEffect(() => {
    ProductApi.getFilterOptions().then((options) => setBrands(options?.brands ?? []));
  }, []);
  return (
    <>
      <AnnouncementTicker />
      <HomePromotions products={initialProducts} />
      <SaleShelf />
      <SmartRecommendationRail surface="home" defaultStrategy="for_you" limit={10} />
      <ProductRail
        ranked
        tone="hot"
        icon="bolt"
        title={en ? 'Best sellers' : 'Bán chạy nhất'}
        note={en ? 'What collectors buy most right now.' : 'Những mô hình được săn nhiều nhất lúc này.'}
        href="/cua-hang?sort=best_selling"
        query={{ sort: 'best_selling', inStock: true }}
      />
      <HomeReviews reviews={reviews} en={en} />
      {brands.length > 0 && (
        <section className="mu-wrap home-grades">
          <h2>{t('gradeTitle')}</h2>
          <nav>
            {brands.map((brand) => (
              <Link href={`/cua-hang?brand=${encodeURIComponent(brand)}`} key={brand} className="home-grade">
                <strong>{brand}</strong>
                <small>{en ? 'Browse models' : 'Xem mô hình'}</small>
              </Link>
            ))}
          </nav>
        </section>
      )}
      <ProductRail
        tone="new"
        icon="star"
        title={en ? 'New arrivals' : 'Hàng mới về'}
        note={en ? 'Fresh on the shelves this week.' : 'Vừa lên kệ, xem trước khi hết.'}
        href="/cua-hang?sort=newest"
        query={{ sort: 'newest', inStock: true }}
      />
      <ProductRail
        tone="deal"
        icon="percent"
        title={en ? 'Great kits under 1,000,000 VND' : 'Giá tốt dưới 1 triệu'}
        note={en ? 'Easy first builds and gifts.' : 'Dễ bắt đầu, hợp làm quà.'}
        href="/cua-hang?maxPrice=1000000"
        query={{ maxPrice: 1_000_000, inStock: true, sort: 'best_selling' }}
      />
      {recent.length >= 2 && (
        <ProductRail
          icon="clock"
          title={en ? 'Recently viewed' : 'Bạn vừa xem'}
          note={en ? 'Pick up where you left off.' : 'Tiếp tục từ chỗ bạn dừng lại.'}
          products={recent}
        />
      )}
      <section className="mu-wrap mu-section sv-home" aria-labelledby="home-services-title">
        <header className="sv-section-head">
          <h2 id="home-services-title">{experience('servicesTitle')}</h2>
          <Link href="/services" className="sv-more">
            {experience('allServices')} →
          </Link>
        </header>
        <ServiceIndex items={collectorServices.slice(0, 3)} />
      </section>
    </>
  );
};

export default Home;
