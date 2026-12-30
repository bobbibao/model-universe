'use client';

import { useCountdown } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { PriceTag } from '@/components/product/price-tag';
import { ProductDescription } from '@/features/catalog/components/product-description';
import { ProductGallery } from '@/features/catalog/components/product-gallery';
import { ShoppingPromises } from '@/features/catalog/components/product-services';
import { isEnglish } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PartModels } from '../components/part-models';
import { PartPurchase } from '../components/part-purchase';
import type { PartView } from '../utils/data';
import { nameIn } from '../utils/labels';
import { PARTS_PATH, partsWith } from '../utils/search';
import '../styles/parts.css';

export interface IPartDetailPageProps {
  readonly part: PartView;
  /** Delivery, payment and returns, in whole sentences. */
  readonly terms: readonly string[];
}

const SaleClock = ({ endsAt }: { readonly endsAt: string | null }) => {
  const t = useTranslations('product.offer');
  const countdown = useCountdown(endsAt);
  if (!countdown) return null;
  return (
    <p className="offer-saving">
      {t('endsIn')}{' '}
      <strong>
        {countdown.days > 0 ? `${t('days', { count: countdown.days })} ` : ''}
        {countdown.clock}
      </strong>
    </p>
  );
};

const PartFacts = ({ part }: { readonly part: PartView }) => {
  const t = useTranslations('parts');
  const tCatalog = useTranslations('catalog');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { sku, categories, condition, dimensions, joint, defect } = part;
  const facts = [
    [tCatalog('condition'), nameIn(condition, locale)],
    [t('dimensions'), dimensions],
    [t('joint'), joint],
  ] as const;
  return (
    <section className="product-story product-profile" aria-labelledby="part-facts-title">
      <h2 id="part-facts-title">{t('details')}</h2>
      <dl className="product-specifications">
        <div>
          <dt>{t('category')}</dt>
          <dd>
            {categories.map((category, index) => (
              <Fragment key={category.slug}>
                {index > 0 ? ', ' : null}
                <Link href={partsWith({ category: [category.slug] })} className="underline">
                  {nameIn(category, locale)}
                </Link>
              </Fragment>
            ))}
          </dd>
        </div>
        {facts.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ) : null,
        )}
        <div className="is-wide">
          <dt>SKU</dt>
          <dd>{sku}</dd>
        </div>
      </dl>
      {defect ? (
        <div className="part-defect">
          <strong>
            {t('defect')} ({t(defect.severity)})
          </strong>
          <p>
            {defect.place}: {defect.effect}
          </p>
        </div>
      ) : null}
    </section>
  );
};

/** One loose part: its photos, its price, the models it fits and everything known about its state. */
export const PartDetailPage = ({ part, terms }: IPartDetailPageProps) => {
  const t = useTranslations('parts');
  const tUx = useTranslations('commerceUX');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { name, category, condition, imageUrl, images, stock, discountPercent } = part;
  return (
    <div className="studio-product-detail mx-auto py-8 lg:px-8">
      <nav aria-label={tUx('breadcrumb')} className="product-breadcrumb mb-6 text-sm text-body dark:text-store-muted">
        <Link href={PARTS_PATH} className="hover:text-brand-hover">
          {t('title')}
        </Link>
        <span aria-hidden="true">/</span>
        {category ? (
          <>
            <Link href={partsWith({ category: [category.slug] })} className="hover:text-brand-hover">
              {nameIn(category, locale)}
            </Link>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span aria-current="page">{name}</span>
      </nav>

      <div className="product-detail-layout">
        <div className={`product-detail-media ${stock > 0 ? '' : 'is-out-of-stock'}`}>
          <ProductGallery images={[...new Set([imageUrl, ...images])]} alt={name} isSoldOut={stock <= 0} />
        </div>
        <div className="product-detail-offer flex flex-col gap-5">
          <p className="product-detail-brand">
            {part.sku} <span> / {nameIn(condition, locale)}</span>
          </p>
          <h1 className="text-3xl font-bold">{name}</h1>
          <section className="offer-panel" aria-label={t('price')}>
            <div className="offer-body">
              <PriceTag
                listPriceVnd={part.listPriceVnd}
                salePriceVnd={part.salePriceVnd}
                discountPercent={discountPercent}
                size="detail"
              />
              {discountPercent > 0 ? <SaleClock endsAt={part.saleEndsAt} /> : null}
            </div>
          </section>
          <PartPurchase part={part} />
          <ShoppingPromises />
        </div>
      </div>

      <div className="product-information">
        <PartFacts part={part} />
        <PartModels part={part} />
        {part.description ? (
          <section className="product-story" aria-labelledby="part-story-title">
            <h2 id="part-story-title">{t('about')}</h2>
            <ProductDescription text={part.description} />
          </section>
        ) : null}
        <section className="product-story" aria-labelledby="part-terms-title">
          <h2 id="part-terms-title">{t('terms')}</h2>
          <ul className="part-terms">
            {terms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};
