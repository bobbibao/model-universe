'use client';

import { Badge, Breadcrumb, Button, Divider, formatVnd, Icon, PriceTag, ProductGallery, Rating } from '@mu/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AskAboutIsland } from '@/features/assistant/islands/ask-about.island';
import { AddToBagIsland } from '@/features/bag/islands/add-to-bag.island';
import { RestockButtonIsland } from '@/features/saved/islands/restock-button.island';
import { SaveButtonIsland } from '@/features/saved/islands/save-button.island';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { CONTACT, messengerWithText } from '@/lib/contact';
import type { ProductCardView, ProductPageView, ProductUnitView } from '../data';
import { BuyBarIsland } from '../islands/buy-bar.island';
import { toPrices } from '../product-card';
import { RecommendationsIsland } from '@/features/recommendations/islands/recommendations.island';
import { ProductVisitIsland } from '@/features/recommendations/islands/visit.island';
import { PageTexts } from '@/i18n/page-texts';
import { ProductGrid } from './product-grid';
import { PurchaseTerms } from './purchase-terms';
import { ProductOffers } from './product-offers';
import { OwnModelLinks, ShoppingPromises } from './product-services';

export interface IProductDetailViewProps {
  readonly locale: Locale;
  /** The model, whichever condition is chosen. */
  readonly listingId: number;
  /** The condition the visitor looks at, with what the shop says about the model. */
  readonly product: Omit<ProductPageView, 'products'>;
  /** The model in every condition, this one included. */
  readonly units: readonly (ProductUnitView & { readonly href: string; readonly conditionText: string })[];
  readonly related: readonly ProductCardView[];
  /** Of a model that a partner sells. */
  readonly sellerName?: string | undefined;
  /** What buyers say about the model. */
  readonly reviews?: ReactNode;
  readonly hasAssistant?: boolean | undefined;
}

const Facts = ({ rows }: { readonly rows: readonly (readonly [string, string | null | undefined])[] }) => (
  <dl className="grid grid-cols-2 gap-3 text-sm">
    {rows.map(([name, value]) =>
      value ? (
        <div key={name}>
          <dt className="text-muted">{name}</dt>
          <dd className="font-medium text-ink">{value}</dd>
        </div>
      ) : null,
    )}
  </dl>
);

export const ProductDetailView = ({
  locale,
  listingId,
  product,
  units,
  related,
  sellerName,
  reviews,
  hasAssistant = false,
}: IProductDetailViewProps) => {
  const t = useTranslations('product');
  const tCrumb = useTranslations('crumbs');
  const isShopOwned = product.partnerId === null;
  const conditionText = units.find(({ id }) => id === product.id)?.conditionText;
  const description = (isEnglish(locale) ? product.descriptionEn : product.descriptionVi) ?? product.description;
  const images = [...new Set([product.imageUrl, ...product.images].filter(Boolean))];

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[
          { label: tCrumb('home'), href: localizePath(locale, '/') },
          { label: tCrumb('store'), href: localizePath(locale, '/cua-hang') },
          ...(product.category
            ? [{ label: product.category.name, href: localizePath(locale, `/cua-hang/${product.category.slug}`) }]
            : []),
          { label: product.name },
        ]}
        className="mb-5"
      />

      <div className="grid grid-cols-1 gap-8 rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm lg:grid-cols-2 lg:p-8">
        <ProductGallery
          key={product.id}
          productName={product.name}
          locale={locale}
          images={images.map((src, index) => ({ src, alt: `${product.name} ${String(index + 1)}` }))}
          isSoldOut={product.stock <= 0}
        />

        <div className="flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={product.itemType === 'new' ? 'brand' : 'gold'} appearance="soft">
                {conditionText}
              </Badge>
              {product.scale ? (
                <Badge tone="neutral" appearance="outline">
                  {product.scale}
                </Badge>
              ) : null}
              <Badge tone="navy" appearance="soft">
                {product.brandName}
              </Badge>
            </div>
            <div className="mt-3 flex items-start justify-between gap-3">
              <h1 className="text-title-lg font-semibold wrap-anywhere text-navy-950">{product.name}</h1>
              <SaveButtonIsland productId={product.id} name={product.name} />
            </div>
            {product.reviewCount > 0 ? (
              <a href="#reviews" className="mt-2 inline-flex min-h-11 items-center">
                <Rating
                  value={product.rating}
                  reviewCount={product.reviewCount}
                  locale={locale}
                  shouldShowValue
                  label={t('rated', { rating: product.rating, count: product.reviewCount })}
                />
              </a>
            ) : null}
          </div>

          <PriceTag
            {...toPrices(product)}
            locale={locale}
            size="detail"
            labels={{
              saleLabel: t('salePrice'),
              listLabel: t('listPrice'),
              saveLabel: (saved) => t('save', { saved }),
            }}
          />
          <ProductOffers product={product} />
          <p className="text-sm font-medium text-ink" role="status">
            {product.stock > 0 ? t('inStock', { stock: product.stock }) : t('soldOut')}
          </p>

          {units.length > 1 ? (
            <nav aria-label={t('conditions')}>
              <ul className="flex flex-wrap gap-2">
                {units.map((unit) => (
                  <li key={unit.id}>
                    <Link
                      href={unit.href}
                      scroll={false}
                      aria-current={unit.id === product.id ? 'true' : undefined}
                      className={`inline-flex min-h-11 flex-col justify-center rounded-control border px-4 py-1.5 text-sm transition-colors hover:border-brand ${
                        unit.id === product.id ? 'border-navy-950 bg-paper' : 'border-ivory-line bg-surface'
                      }`}
                    >
                      <span className="font-medium text-ink">{unit.conditionText}</span>
                      <span className="text-xs text-muted">
                        {unit.stock > 0 ? formatVnd(unit.salePriceVnd, locale) : t('soldOut')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <BuyBarIsland
            name={product.name}
            summary={[conditionText, formatVnd(product.salePriceVnd, locale)].filter(Boolean).join(' · ')}
            isInStock={product.stock > 0}
          >
            {product.stock <= 0 ? <RestockButtonIsland productId={product.id} name={product.name} /> : null}
            {isShopOwned && product.stock > 0 ? (
              <AddToBagIsland
                key={product.id}
                productId={product.id}
                name={product.name}
                priceVnd={product.salePriceVnd}
                stock={product.stock}
                isHoldable={product.isHoldable}
              />
            ) : null}
            {isShopOwned ? <OwnModelLinks productId={product.id} /> : null}
          </BuyBarIsland>
          {product.partnerId === null ? null : (
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink">
              {sellerName === undefined ? t('partnerNote') : t('soldBy', { name: sellerName })}
              <Link
                href={`/sellers/${String(product.partnerId)}`}
                className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline"
              >
                {t('sellerStore')}
              </Link>
            </p>
          )}

          <ShoppingPromises />

          {description ? (
            <p className="text-sm leading-relaxed whitespace-pre-line text-ink-muted">{description}</p>
          ) : null}

          <Divider />

          <Facts
            rows={[
              [t('brand'), product.brandName],
              [t('modelCode'), product.modelCode],
              [t('scale'), product.scale],
              [t('condition'), conditionText],
              [t('assembly.title'), t(`assembly.${product.assemblyState}`)],
              [t('conditionNote'), product.conditionNote],
              [t('box'), product.boxCondition],
              [t('included'), product.includedAccessories.join(', ') || t('toInspect')],
              [t('missing'), product.missingAccessories.join(', ')],
              [t('defects'), product.defects.join(', ') || t(product.itemType === 'new' ? 'noDefects' : 'toInspect')],
              [t('dimensions'), product.dimensions],
              [t('weight'), product.weight],
              ['SKU', product.sku],
            ]}
          />
          <p className="flex gap-2.5 text-sm text-muted">
            <Icon name="play" size={18} className="mt-0.5 shrink-0 text-brand" />
            {t('unboxing')}
          </p>

          <PurchaseTerms locale={locale} product={product} conditionText={conditionText ?? ''} />

          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant={product.partnerId === null ? 'secondary' : 'primary'}>
              <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
                <Icon name="phone" size={16} />
                {t('orderOnZalo')}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a
                href={messengerWithText(t('inquiry', { name: product.name }))}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('askOnMessenger')}
              </a>
            </Button>
            {hasAssistant ? (
              <AskAboutIsland
                label={t('askAssistant')}
                question={t('question', { id: product.id, name: product.name })}
              />
            ) : null}
            <Button asChild variant="ghost">
              <Link href="/cua-hang">{t('backToStore')}</Link>
            </Button>
          </div>
        </div>
      </div>

      {reviews}

      <PageTexts locale={locale} namespaces={['recommendations']}>
        <RecommendationsIsland
          key={listingId}
          surface="product_detail"
          productId={listingId}
          className="mt-12"
          fallback={
            related.length > 0 ? (
              <section className="mt-12" aria-labelledby="related-products-heading">
                <h2 id="related-products-heading" className="mb-5 text-title-md font-semibold text-navy-950">
                  {t('related')}
                </h2>
                <ProductGrid locale={locale} products={related} />
              </section>
            ) : null
          }
        />
      </PageTexts>
      <ProductVisitIsland productId={listingId} name={product.name} priceVnd={product.salePriceVnd} />
    </div>
  );
};
