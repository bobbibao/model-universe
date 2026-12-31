'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, startTransition, useOptimistic, useRef } from 'react';
import { AskAbout } from '@/features/assistant/components/ask-about';
import { RecommendationShelf } from '@/features/recommendations/components/recommendation-shelf';
import { ProductVisit } from '@/features/recommendations/components/visit';
import { RatingStars } from '@/features/reviews/components/rating-stars';
import { isEnglish, type Locale } from '@/i18n/config';
import { Link, useRouter } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { itemTypeLabel } from '../utils/condition-label';
import type { ProductCardView, ProductPageView, ProductUnitView } from '../utils/data';
import { ProductDescription } from '../components/product-description';
import { ProductDock } from '../components/product-dock';
import { ProductGallery } from '../components/product-gallery';
import { ProductPurchase } from '../components/product-purchase';
import { toProductCardData } from '../utils/product-card';
import { ConditionPicker } from '../components/condition-picker';
import { memberPaysVnd, OfferPanel } from '../components/offer-panel';
import { ProductProfile } from '../components/product-profile';
import { ShoppingPromises } from '../components/product-services';

export interface IProductDetailPageProps {
  readonly locale: Locale;
  /** The model, whichever condition is chosen. */
  readonly listingId: number;
  /** The condition of the address, with what the shop says about the model. */
  readonly product: Omit<ProductPageView, 'products'>;
  /** The model in every condition, this one included. */
  readonly units: readonly (ProductUnitView & { readonly href: string })[];
  readonly related: readonly ProductCardView[];
  /** Free gifts that can come with this product. */
  readonly gifts?: ReactNode;
  /** What buyers say about the model. */
  readonly reviews?: ReactNode;
  readonly hasAssistant?: boolean | undefined;
}

/** Another condition shows at once, while its address opens. */
const useChosenUnit = ({ product, units }: Pick<IProductDetailPageProps, 'product' | 'units'>) => {
  const router = useRouter();
  const [chosenId, setChosenId] = useOptimistic(product.id);
  const unit = units.find(({ id }) => id === chosenId);
  const choose = (id: number): void => {
    const next = units.find((option) => option.id === id);
    if (!next || id === chosenId) return;
    startTransition(() => {
      setChosenId(id);
      router.push(next.href, { scroll: false });
    });
  };
  return { unit: unit ?? { ...product, href: `/san-pham/${product.slug}` }, choose };
};

export const ProductDetailPage = ({
  locale,
  listingId,
  product,
  units,
  related,
  gifts,
  reviews,
  hasAssistant = false,
}: IProductDetailPageProps) => {
  const t = useTranslations('catalog');
  const tUx = useTranslations('commerceUX');
  const tSeller = useTranslations('sellerStore');
  const { money } = useShopFormat();
  const place = useRef<HTMLDivElement>(null);
  const { unit, choose } = useChosenUnit({ product, units });
  const { name, brandName, scale, modelCode, rating, reviewCount } = product;
  const isInStock = unit.stock > 0;
  const condition = itemTypeLabel(unit.itemType, locale);
  const description = isEnglish(locale) ? product.descriptionEn : product.descriptionVi;

  return (
    <div className="studio-product-detail mx-auto py-8 lg:px-8">
      <nav aria-label={tUx('breadcrumb')} className="product-breadcrumb mb-6 text-sm text-body dark:text-store-muted">
        <Link href="/cua-hang" className="hover:text-brand-hover">
          {t('title')}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{name}</span>
      </nav>

      <div className="product-detail-layout">
        <div className={`product-detail-media ${isInStock ? '' : 'is-out-of-stock'}`}>
          <ProductGallery
            key={unit.id}
            images={[...new Set([unit.imageUrl, ...unit.images].filter(Boolean))]}
            alt={`${name} · ${condition}`}
            isSoldOut={!isInStock}
          />
        </div>

        <div className="product-detail-offer flex flex-col gap-5">
          <p className="product-detail-brand">
            {brandName} <span> / {[scale, modelCode].find(Boolean) ?? 'MODEL UNIVERSE'}</span>
          </p>
          <h1 className="text-3xl font-bold">{name}</h1>
          {reviewCount > 0 ? (
            <a className="product-rating-link" href="#reviews">
              <RatingStars rating={rating} size="sm" />
              <strong>{rating.toFixed(1)}</strong>
              <span>{t('reviewCount', { count: reviewCount })}</span>
            </a>
          ) : null}
          <OfferPanel unit={unit} gifts={unit.id === product.id ? gifts : null} />
          <ConditionPicker units={units} selected={unit} onSelect={choose} />
          {unit.partnerId === null ? null : (
            <Link
              className="text-sm underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center"
              href={`/sellers/${String(unit.partnerId)}`}
            >
              {tSeller('view')}
            </Link>
          )}
          <ProductPurchase key={unit.id} unit={unit} listingId={listingId} path={unit.href} place={place} />
          <ShoppingPromises />
          {hasAssistant ? (
            <div className="product-secondary-actions">
              <AskAbout label={t('askAssistant')} question={t('assistantPrompt', { id: product.id, name })} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="product-information">
        <ProductProfile unit={unit} />
        <section className="product-story" aria-labelledby="product-story-title">
          <h2 id="product-story-title">{tUx('aboutProduct')}</h2>
          <ProductDescription text={[description, product.description].find(Boolean) ?? tUx('descriptionPending')} />
        </section>
      </div>
      {reviews}
      <RecommendationShelf
        key={listingId}
        surface="product_detail"
        productId={listingId}
        related={related.map(toProductCardData)}
      />
      <ProductVisit
        productId={listingId}
        name={name}
        priceVnd={product.salePriceVnd}
        card={toProductCardData(product)}
      />
      <ProductDock
        key={isInStock ? 'buy' : 'ask'}
        name={name}
        condition={condition}
        price={money(memberPaysVnd(unit))}
        isInStock={isInStock}
        place={place}
      />
    </div>
  );
};
