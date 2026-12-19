'use client';
import HoldRequestDialog from '../../reservations/HoldRequestDialog';
import { initialConditionOptionId, orderConditionOptions } from '@/shared/product-condition-option';

import { rememberViewed } from '@/shared/client/recentlyViewed';
import { trackRecommendationEvent } from '@/shared/client/behaviorTracker';
import { memberPrice } from '@/shared/pricing';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { productPath } from '@/shared/slug';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import useCustomerActionRefresh from '@/hooks/useCustomerActionRefresh';
import Link from '@/i18n/navigation';
import { useRouter } from '@/i18n/navigation';
import { useParams, useSearchParams } from 'next/navigation';
import ProductApi from '@/core/client/api/Product';
import { useCart } from '@/shared/client/providers/CartProvider';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import { useCustomerAssistant } from '@/shared/client/providers/CustomerAssistantProvider';
import { CUSTOMER_ASSISTANT_ENABLED } from '@/shared/customer-assistant-policy';
import { formatVND } from '@/shared/server/utils/utils';
import { useWishlist } from '@/shared/client/providers/WishlistProvider';
import OfferPanel from '../components/OfferPanel';
import type { ProductConditionOption, ProductDetail as ProductDetailType } from '@/shared/types/product';
import ProductGallery from '../components/ProductGallery';
import ProductReviews from '../components/ProductReviews';
import ProductDescription from '../components/ProductDescription';
import PromoIcon from '@/components/PromoIcon';
import ProductRecommendations from '../components/ProductRecommendations';
import RestockAlert from '../components/RestockAlert';
import { trackAddToCart, trackViewContent } from '@/shared/client/utils/tracking';
import AdminIcon from '@/components/Admin/AdminIcon';
import ProductImage from '@/components/ProductImage';
import RatingStars from '../components/RatingStars';

// The URL parameter that keeps the chosen condition (a condition option's product id) when the page is shared.
const CONDITION_PARAM = 'tinh-trang';

const InfoItem = ({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) => (
  <div className={wide ? 'is-wide' : undefined}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

// The units a customer can choose: the main listing and its condition options (an older response has only the
// listing itself).
const unitsOf = (product: ProductDetailType): ProductConditionOption[] =>
  product.conditionOptions?.length
    ? orderConditionOptions(product.conditionOptions)
    : [
        {
          id: product.id,
          uuid: product.uuid ?? '',
          slug: product.slug ?? '',
          sku: product.sku,
          isMain: true,
          condition: product.condition ?? 'new',
          conditionPercent: product.conditionPercent ?? null,
          conditionNote: product.conditionNote ?? null,
          missingAccessories: product.missingAccessories ?? [],
          defects: product.defects ?? [],
          includedAccessories: product.includedAccessories ?? [],
          boxCondition: product.boxCondition ?? null,
          assemblyState: product.assemblyState,
          imageUrl: product.imageUrl,
          images: product.images,
          stock: product.stock,
          price: product.price,
          listPriceVerified: product.listPriceVerified,
          salePrice: product.salePrice,
          discountPercent: product.discountPercent,
          discountEndsAt: product.discountEndsAt,
          managedSale: product.managedSale,
        },
      ];

// Preserve the SKU in the URL, including sold-out combinations.
const initialUnitId = (product: ProductDetailType, requested: number | null) =>
  initialConditionOptionId(unitsOf(product), product.selectedOptionId ?? product.id, requested);

const ProductDetail = ({ initialProduct }: { initialProduct?: ProductDetailType } = {}) => {
  const t = useTranslations('catalog');
  const conditionTypes = useProductConditions();
  const ux = useTranslations('commerceUX');
  const restockText = useTranslations('customerTools');
  const seller = useTranslations('sellerStore');
  const locale = useLocale();
  // The SEO page passes the slug; older /shop/product/<id> links redirect to it.
  const params = useParams<{ id?: string; slug?: string }>();
  const searchParams = useSearchParams();
  const requestedUnit = Number(searchParams.get(CONDITION_PARAM)) || null;
  const productKey = params.slug || (Number(params.id) > 0 ? Number(params.id) : null);
  const [product, setProduct] = useState<ProductDetailType | null | undefined>(initialProduct);
  const [unitId, setUnitId] = useState(initialProduct ? initialUnitId(initialProduct, requestedUnit) : 0);
  const [quantity, setQuantity] = useState(1);
  const wishlist = useWishlist();
  const [holdOpen, setHoldOpen] = useState(false);
  const purchaseRef = useRef<HTMLDivElement>(null);
  const [purchaseVisible, setPurchaseVisible] = useState(true);
  const [addedUnit, setAddedUnit] = useState<number | null>(null);
  const router = useRouter();
  const { addItem } = useCart();
  const { user } = useCurrentUser();
  const agent = useCustomerAssistant();

  const loadProduct = useCallback(
    async (resetSelection: boolean) => {
      if (!productKey) {
        setProduct(null);
        return;
      }
      const result = await ProductApi.getProduct(productKey);
      setProduct(result ?? null);
      if (result && resetSelection) {
        trackViewContent({ id: String(result.id), name: result.name, price: result.salePrice, quantity: 1 });
        rememberViewed(result);
        trackRecommendationEvent({
          eventType: 'product_view',
          productId: result.id,
          categoryId: result.categoryId,
          priceVnd: result.salePrice ?? result.price,
          surface: 'product_detail',
        });
      }
      if (resetSelection) {
        setQuantity(1);
        if (result)
          setUnitId(
            initialUnitId(result, Number(new URLSearchParams(window.location.search).get(CONDITION_PARAM)) || null),
          );
      }
    },
    [productKey],
  );

  useEffect(() => {
    if (!initialProduct && productKey) {
      void loadProduct(true);
    } else if (initialProduct) {
      trackViewContent({ id: String(initialProduct.id), name: initialProduct.name, price: initialProduct.salePrice, quantity: 1 });
      rememberViewed(initialProduct);
      trackRecommendationEvent({
        eventType: 'product_view',
        productId: initialProduct.id,
        categoryId: initialProduct.categoryId,
        priceVnd: initialProduct.salePrice ?? initialProduct.price,
        surface: 'product_detail',
      });
    }
  }, [initialProduct, productKey, loadProduct]);

  useEffect(() => {
    if (!product?.id) return;
    const viewedProductId = product.id;
    const viewedCategoryId = product.categoryId;
    const viewedPrice = product.salePrice ?? product.price;
    const enteredAt = Date.now();
    return () => {
      const dwellMs = Date.now() - enteredAt;
      if (dwellMs >= 4000) {
        trackRecommendationEvent({
          eventType: 'dwell',
          productId: viewedProductId,
          categoryId: viewedCategoryId,
          dwellMs,
          priceVnd: viewedPrice,
          surface: 'product_detail',
        });
      }
    };
  }, [product?.id, product?.categoryId, product?.salePrice, product?.price]);

  // The saved list is shared (WishlistProvider) and refreshes itself after the assistant changes it.
  const refreshAssistantChanges = useCallback(() => {
    void loadProduct(false);
  }, [loadProduct]);
  useCustomerActionRefresh('review', refreshAssistantChanges);

  useEffect(() => {
    const element = purchaseRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setPurchaseVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [product?.id]);
  useEffect(() => setAddedUnit(null), [unitId, quantity]);

  const units = useMemo(() => (product ? unitsOf(product) : []), [product]);
  // The chosen unit: what is priced, pictured, put in the cart, saved or reserved.
  const unit = units.find((item) => item.id === unitId) ?? units[0];
  const unitPath = unit ? productPath(unit) : product ? productPath(product) : '';
  const chooseUnit = (id: number) => {
    const chosen = units.find((item) => item.id === id);
    if (!chosen || chosen.id === unitId) return;
    setUnitId(id);
    setQuantity(1);
    router.push(productPath(chosen), { scroll: false });
  };

  // Saving uses the shared list, so the heart on every product card on this page agrees with this button.
  const saved = !!unit && !!wishlist?.saved(unit.id);
  const toggleWishlist = () => {
    if (!unit || !wishlist) return;
    void wishlist.toggle({
      id: unit.id,
      name: product?.name ?? '',
      categoryId: product?.categoryId ?? null,
      priceVnd: unit.salePrice ?? unit.price,
    });
  };

  if (product === undefined) {
    return (
      <div className="flex justify-center py-32">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (product === null || !unit) {
    return (
      <div className="py-32 text-center">
        <p className="mb-4 text-xl">{t('notFound')}</p>
        <Link href="/cua-hang" className="font-medium text-brand-hover hover:underline">
          {t('backToShop')}
        </Link>
      </div>
    );
  }

  const inStock = unit.stock > 0;
  // The listing as the chosen unit: its price, discount and stock (the model's name and brand stay the listing's).
  const offer: ProductDetailType = { ...product, ...unit, id: unit.id, images: unit.images };
  const listOrInspect = (items: string[]) => items.join(', ') || t('inspectionRequired');
  const addToCart = () => {
    if (!inStock) return;
    if (addItem({ ...offer, name: product.name, brandName: product.brandName }, quantity)) {
      trackAddToCart({ id: String(unit.id), name: product.name, price: unit.salePrice, quantity });
      trackRecommendationEvent({
        eventType: 'add_to_cart',
        productId: product.id,
        categoryId: product.categoryId,
        priceVnd: unit.salePrice ?? unit.price,
        surface: 'product_detail',
      });
      setAddedUnit(unit.id);
    }
  };

  return (
    <div className="studio-product-detail mx-auto py-8 lg:px-8">
      <nav aria-label={ux('breadcrumb')} className="product-breadcrumb mb-6 text-sm text-body dark:text-store-muted">
        <Link href="/cua-hang" className="hover:text-brand-hover">
          {t('title')}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <div className="product-detail-layout">
        <div className={`product-detail-media ${!inStock ? 'is-out-of-stock' : ''}`}>
          <ProductGallery
            images={[unit.imageUrl, ...unit.images]}
            alt={`${product.name} · ${conditionTypes.label(unit.condition)}`}
            isSoldOut={!inStock}
          />
          {!!product.imageAttributions?.length && (
            <details className="mt-4 text-xs text-body">
              <summary className="cursor-pointer">{t('imageCredits')}</summary>
              {product.imageAttributions.map((credit) => (
                <p className="mt-2" key={credit.imageUrl}>
                  <a href={credit.source} target="_blank" rel="noreferrer" className="underline">
                    {credit.creator}
                  </a>{' '}
                  ·{' '}
                  <a href={credit.licenseUrl} target="_blank" rel="noreferrer" className="underline">
                    {credit.license}
                  </a>{' '}
                  · WebP
                </p>
              ))}
            </details>
          )}
        </div>

        <div className="product-detail-offer flex flex-col gap-5">
          <p className="product-detail-brand">
            {product.brandName} <span> / {product.scale || product.modelCode || 'MODEL UNIVERSE'}</span>
          </p>
          <h1 className="text-3xl font-bold">{product.name}</h1>
          {product.reviewCount > 0 && (
            <a className="product-rating-link" href="#reviews">
              <RatingStars rating={product.rating} size="sm" />
              <strong>{product.rating.toFixed(1)}</strong>
              <span>{t('reviewCount', { count: product.reviewCount })}</span>
            </a>
          )}
          <OfferPanel product={offer} />
          <ConditionPicker shopOwned={!product.partnerId} units={units} selected={unit} onSelect={chooseUnit} />
          {product.partnerId && (
            <Link className="text-sm underline max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center" href={`/sellers/${product.partnerId}`}>
              {seller('view')}
            </Link>
          )}

          <div
            className={`product-purchase ${!inStock ? 'is-out-of-stock' : ''}`}
            id="product-purchase"
            ref={purchaseRef}
            role="group"
            aria-label={ux('purchaseActions')}
            tabIndex={-1}
          >
            {!inStock && (
              <div className="product-detail-soldout-banner mb-4" role="status">
                <div className="soldout-banner-icon">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </div>
                <div className="soldout-banner-info">
                  <strong>{locale === 'en' ? 'Temporarily Out of Stock' : 'Mô hình này hiện đang tạm hết hàng'}</strong>
                  <p>
                    {locale === 'en'
                      ? 'Click below to be notified immediately when restocked.'
                      : 'Bật thông báo bên dưới để nhận tin ngay khi mô hình có hàng trở lại.'}
                  </p>
                </div>
              </div>
            )}
            {/* One row: quantity, add to cart, and the heart that saves the model. */}
            <div className={`product-purchase-actions${inStock ? '' : ' is-restock'}`}>
              {inStock && (
                <div className="product-quantity" role="group" aria-label={t('quantity')}>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    aria-label={t('decrease')}
                  >
                    −
                  </button>
                  <output aria-live="polite">{quantity}</output>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.min(unit.stock, quantity + 1))}
                    disabled={quantity >= unit.stock}
                    aria-label={t('increase')}
                  >
                    +
                  </button>
                </div>
              )}
              {inStock ? (
                <button type="button" onClick={addToCart} className="product-add-button" aria-label={t('addToCart')}>
                  <span className="product-add-label-long">{t('addToCart')}</span>
                  <span className="product-add-label-short">{ux('addToCartShort')}</span>
                </button>
              ) : (
                <RestockAlert key={unit.id} productId={unit.id} className="product-detail-alert-btn" />
              )}
              <button
                type="button"
                onClick={toggleWishlist}
                aria-pressed={saved}
                aria-label={ux(saved ? 'unsaveProduct' : 'saveProduct', { name: product.name })}
                title={ux(saved ? 'unsaveProduct' : 'saveProduct', { name: product.name })}
                disabled={!!unit && !!wishlist?.busy(unit.id)}
                className="product-save-button"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20.5s-7.5-4.6-9.3-9.4C1.6 8 3.5 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.5 0 5.4 3.5 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4Z" />
                </svg>
              </button>
            </div>
            {/* Offered only for a unit the shop can really hold, not as a dead end inside the dialog. */}
            {!product.partnerId && unit?.holdable !== false && (
              <div className="product-hold-entry">
                <button
                  type="button"
                  className="product-hold-button"
                  disabled={!inStock}
                  aria-describedby="product-hold-hint"
                  onClick={() => {
                    if (!user) {
                      router.push(`/auth/signin?redirect=${encodeURIComponent(unitPath)}`);
                      return;
                    }
                    setHoldOpen(true);
                  }}
                >
                  <PromoIcon name="calendar" size={19} />
                  <span>
                    <strong>
                      {t('reserve')}
                      <PromoIcon name="arrow" size={15} />
                    </strong>
                    <small id="product-hold-hint">{t(inStock ? 'reserveHint' : 'reserveUnavailable')}</small>
                  </span>
                </button>
                <Link className="product-hold-manage" href="/reservations">
                  {t('manageHolds')}
                </Link>
              </div>
            )}
            {/* Own this model? Sell it, trade it in or pawn it, with this model and condition already chosen. */}
            {!product.partnerId && (
              <nav className="product-own-services" aria-label={t('ownServicesTitle')}>
                <span>{t('ownServicesTitle')}</span>
                <div>
                  {(
                    [
                      ['sell', 'ownSell'],
                      ['trade', 'ownTrade'],
                      ['pawn', 'ownPawn'],
                    ] as const
                  ).map(([service, label]) => {
                    const target = `/services/${service}?mau=${unit.id}`;
                    return (
                      <Link
                        key={service}
                        href={user ? target : `/auth/signin?redirect=${encodeURIComponent(target)}`}
                      >
                        {t(label)}
                      </Link>
                    );
                  })}
                </div>
              </nav>
            )}
            {!inStock && (
              <p className="detail-restock-hint mt-3">
                <PromoIcon name="info" size={14} />
                <span>
                  {locale === 'en'
                    ? 'Free notification · No pre-payment or deposit required'
                    : 'Thông báo miễn phí · Không cần đặt cọc hay thanh toán trước'}
                </span>
              </p>
            )}
            {inStock && (
              <div className="product-purchase-feedback" role="status" aria-live="polite">
                {addedUnit === unit.id && (
                  <>
                    <AdminIcon name="check" size={18} />
                    <span>{ux('addedToCart')}</span>
                    <Link href="/cart">{ux('viewCart')} →</Link>
                  </>
                )}
              </div>
            )}
          </div>

          <ul className="product-service-strip" aria-label={ux('shoppingServices')}>
            {(
              [
                ['truck', 'shippingService', 'shippingServiceNote'],
                ['coin', 'paymentService', 'paymentServiceNote'],
                ['package', 'returnsService', 'returnsServiceNote'],
              ] as const
            ).map(([icon, title, note]) => (
              <li key={title}>
                <PromoIcon name={icon} size={20} />
                <div>
                  <strong>{ux(title)}</strong>
                  <span>{ux(note)}</span>
                </div>
              </li>
            ))}
          </ul>

          {CUSTOMER_ASSISTANT_ENABLED && (
            <div className="product-secondary-actions">
              <button
                type="button"
                onClick={() => agent.open(t('assistantPrompt', { id: product.id, name: product.name }))}
                className="product-secondary-action"
              >
                <PromoIcon name="star" size={16} />
                {t('askAssistant')}
              </button>
            </div>
          )}
        </div>
      </div>

      {holdOpen && (
        <HoldRequestDialog
          productId={unit.id}
          quantity={quantity}
          productName={product.name}
          productImage={unit.imageUrl || unit.images?.[0]}
          unitPrice={unit.price}
          onClose={() => setHoldOpen(false)}
        />
      )}
      <div className="product-information">
        <section className="product-story product-profile" aria-labelledby="product-profile-title">
          <h2 id="product-profile-title">{t('details')}</h2>
          <dl className="product-specifications">
            <InfoItem label={t('brand')} value={product.brandName} />
            {product.modelCode && <InfoItem label={t('modelCode')} value={product.modelCode} />}
            {product.scale && <InfoItem label={t('scale')} value={product.scale} />}
            <InfoItem label={t('condition')} value={conditionTypes.label(unit.condition)} />
            {unit.assemblyState && <InfoItem label={t('assembly')} value={t(unit.assemblyState)} />}
            {unit.boxCondition && <InfoItem label={t('box')} value={unit.boxCondition} />}
            <InfoItem
              label={t('availability')}
              value={
                inStock ? (
                  <span className="text-success">{t('availableCount', { count: unit.stock })}</span>
                ) : (
                  <span className="text-danger">{t('soldOut')}</span>
                )
              }
            />
            <InfoItem label="SKU" value={unit.sku} wide />
          </dl>
          {/* What comes in the box and what is known to be wrong, then the unboxing advice: a checklist, not prose. */}
          <ul className="product-checklist">
            <li className={unit.includedAccessories.length ? '' : 'is-pending'}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16zM3.5 8 12 12.5 20.5 8M12 12.5v8" strokeLinejoin="round" />
              </svg>
              <span>
                <small>{t('accessories')}</small>
                <strong>{listOrInspect(unit.includedAccessories)}</strong>
              </span>
            </li>
            {unit.missingAccessories.length > 0 && (
              <li className="is-warning">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M12 4 21 19H3zM12 10v4M12 16.5h.01" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
                <span>
                  <small>{t('missingAccessories')}</small>
                  <strong>{unit.missingAccessories.join(', ')}</strong>
                </span>
              </li>
            )}
            <li className={unit.defects.length ? 'is-warning' : unit.condition === 'new' ? '' : 'is-pending'}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" strokeLinecap="round" />
              </svg>
              <span>
                <small>{t('defects')}</small>
                {/* A new unit with no recorded defect says so, as its condition card above does. */}
                <strong>
                  {unit.defects.length || unit.condition !== 'new' ? listOrInspect(unit.defects) : t('noDefects')}
                </strong>
              </span>
            </li>
            <li className="is-tip">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M3.5 7.5h11v9h-11zM14.5 10.5l6-3v9l-6-3" strokeLinejoin="round" />
              </svg>
              <span>{t('unboxing')}</span>
            </li>
          </ul>
        </section>
        <section className="product-story" aria-labelledby="product-story-title">
          <h2 id="product-story-title">{ux('aboutProduct')}</h2>
          <ProductDescription
            text={
              (locale === 'vi' ? product.descriptionVi : product.descriptionEn) ||
              product.description ||
              ux('descriptionPending')
            }
          />
        </section>
      </div>
      <ProductReviews
        productId={product.id}
        rating={product.rating}
        reviewCount={product.reviewCount}
        distribution={product.ratingDistribution}
        onReviewSubmitted={() => loadProduct(false)}
      />
      <ProductRecommendations key={product.id} productId={product.id} />
      {!purchaseVisible && (
        <div className="product-dock" aria-label={ux('purchaseActions')}>
          <div>
            <strong>{product.name}</strong>
            <span>
              {conditionTypes.label(unit.condition)} · {formatVND(unitPays(unit, !product.partnerId), locale)}
            </span>
          </div>
          <button
            type="button"
            className="mu-button"
            aria-label={inStock ? undefined : restockText('startAlert')}
            onClick={() => {
              document.getElementById('product-purchase')?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                block: 'center',
              });
              const target = purchaseRef.current?.querySelector<HTMLElement>(
                '.product-add-button, .product-purchase-actions .restock-action a',
              );
              (target && !target.matches(':disabled') ? target : purchaseRef.current)?.focus({ preventScroll: true });
            }}
          >
            {inStock ? (
              ux('chooseAndBuy')
            ) : (
              <>
                <span className="product-dock-label-long">{restockText('startAlert')}</span>
                <span className="product-dock-label-short">{ux('dockAlertShort')}</span>
              </>
            )}{' '}
            <span aria-hidden="true">↑</span>
          </button>
        </div>
      )}
    </div>
  );
};

// The conditions a model is sold in, as cards to choose from (native radios: arrow keys move between them), each with
// its price and stock; below, what the chosen condition means and what is missing or wrong with it.
// What a unit costs the customer: its sale price during a sale, else for a shop unit the member price (the web price R
// less the 10% member code), else its price.
const unitPays = (unit: ProductConditionOption, shopOwned: boolean) =>
  unit.salePrice < unit.price ? unit.salePrice : shopOwned ? memberPrice(unit.price) : unit.price;

const ConditionPicker = ({
  units,
  selected,
  onSelect,
  shopOwned,
}: {
  units: ProductConditionOption[];
  selected: ProductConditionOption;
  onSelect: (id: number) => void;
  shopOwned: boolean;
}) => {
  const t = useTranslations('catalog');
  const conditionTypes = useProductConditions();
  const locale = useLocale();
  const facts = [
    ...(selected.conditionLabels ?? []),
    selected.conditionPercent
      ? locale === 'en'
        ? `Condition: ${selected.conditionPercent}%`
        : `Độ mới: ${selected.conditionPercent}%`
      : null,
    selected.conditionNote,
    selected.missingAccessories.length > 0 && `${t('missingAccessories')}: ${selected.missingAccessories.join(', ')}`,
    selected.condition !== 'new' && selected.defects.length > 0 && `${t('defects')}: ${selected.defects.join(', ')}`,
  ].filter(Boolean) as string[];
  return (
    <section className="condition-picker" aria-labelledby="condition-picker-title">
      <div className="condition-picker-head">
        <h2 id="condition-picker-title">
          {units.length > 1
            ? locale === 'en'
              ? 'Other conditions of this model'
              : 'Các tình trạng khác của mẫu này'
            : t('condition')}
        </h2>
        {units.length > 1 && (
          <span className="condition-options-count">
            {units.length} {locale === 'en' ? 'options' : 'lựa chọn'}
          </span>
        )}
      </div>
      {units.length > 1 && (
        <div className="condition-options" role="radiogroup" aria-labelledby="condition-picker-title">
          {units.map((unit) => (
            <label key={unit.id} className={`condition-option${unit.stock <= 0 ? ' is-soldout' : ''}`}>
              <input
                type="radio"
                name="condition-option"
                value={unit.id}
                checked={unit.id === selected.id}
                onChange={() => onSelect(unit.id)}
              />
              <span className="condition-option-card">
                <span className="condition-option-radio" aria-hidden="true" />
                <span className="condition-option-image" aria-hidden="true">
                  <ProductImage src={unit.imageUrl} alt="" sizes="48px" className="object-contain" />
                </span>
                <span className="condition-option-description">
                  <span className={`condition-chip is-${unit.condition}`}>
                    {conditionTypes.label(unit.condition)}
                    {unit.conditionPercent ? ` · ${unit.conditionPercent}%` : ''}
                  </span>
                  <span className="condition-option-note">
                    {unit.conditionLabels?.join(' · ') ||
                      unit.conditionNote ||
                      (locale === 'en' ? 'No issues recorded' : 'Không ghi nhận lỗi')}
                  </span>
                </span>
                <span className="condition-option-price">
                  <strong>{formatVND(unitPays(unit, shopOwned), locale)}</strong>
                  <small className={unit.stock > 0 ? 'is-available' : ''}>
                    {unit.stock > 0 ? t('conditionStock', { count: unit.stock }) : t('conditionSoldOut')}
                  </small>
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
      {facts.length > 0 ? (
        <details className={`condition-details is-${selected.condition}`}>
          <summary>
            {locale === 'en' ? 'View the selected condition details' : 'Xem chi tiết tình trạng đã chọn'}
          </summary>
          <ul>
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </details>
      ) : units.length === 1 ? (
        <div className={`condition-details is-${selected.condition}`}>
          <span className={`condition-chip is-${selected.condition}`}>{conditionTypes.label(selected.condition)}</span>
          <p>{locale === 'en' ? 'No issues recorded' : 'Không ghi nhận lỗi'}</p>
        </div>
      ) : null}
    </section>
  );
};

export default ProductDetail;
