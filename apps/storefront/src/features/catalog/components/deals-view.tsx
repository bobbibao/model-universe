'use client';

import { Badge, Breadcrumb, formatVnd, Icon, ProductCard, type IProductCardLinkProps } from '@mu/ui';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { FREESHIP_TIERS } from '@/seo/metadata';
import type { ProductCardView } from '../data';
import { toProductCardData } from '../product-card';

export interface IDealsViewProps {
  readonly locale: Locale;
  readonly products: readonly ProductCardView[];
}

export const DealsView = ({ locale, products }: IDealsViewProps) => {
  const isEn = isEnglish(locale);
  const renderCardLink = ({ href, className, 'aria-label': ariaLabel, children }: IProductCardLinkProps) => (
    <Link href={href} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[
          { label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') },
          { label: isEn ? 'Deals' : 'Ưu đãi' },
        ]}
        className="mb-5"
      />

      <section className="rounded-panel bg-navy-950 p-7 text-cream sm:p-10">
        <Badge tone="gold" appearance="soft" size="sm">
          {isEn ? 'Current offers' : 'Ưu đãi đang áp dụng'}
        </Badge>
        <h1 className="mt-4 text-title-xl font-semibold text-white">
          {isEn ? 'Vouchers, free shipping & deals' : 'Voucher, freeship & ưu đãi mô hình'}
        </h1>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FREESHIP_TIERS.map((tier) => (
            <div key={tier.code} className="rounded-card border border-white/15 bg-navy-900/75 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-gold">
                  <Icon name="truck" size={16} />
                  {tier.code}
                </span>
                <Badge tone="brand" appearance="solid" size="sm">
                  -{formatVnd(tier.maxShippingVnd, locale)}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-navy-300">
                {isEn
                  ? `Shipping support up to ${formatVnd(tier.maxShippingVnd, locale)} for orders from ${formatVnd(tier.minOrderVnd, locale)}.`
                  : `Hỗ trợ phí ship tới ${formatVnd(tier.maxShippingVnd, locale)} cho đơn từ ${formatVnd(tier.minOrderVnd, locale)}.`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {products.length > 0 ? (
        <section className="mt-10" aria-labelledby="deals-products-heading">
          <h2 id="deals-products-heading" className="mb-5 text-title-md font-semibold text-navy-950">
            {isEn ? 'Highlighted kits' : 'Mô hình ưu đãi nổi bật'}
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={toProductCardData(product)}
                locale={locale}
                renderLink={renderCardLink}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
