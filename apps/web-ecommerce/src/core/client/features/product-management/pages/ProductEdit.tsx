'use client';

import ProductOwnership from '../components/ProductOwnership';
import { useTranslations } from 'next-intl';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from '@/i18n/navigation';
import { useRouter } from '@/i18n/navigation';
import { useParams, useSearchParams } from 'next/navigation';
import Breadcrumb from '@/components/Breadcrumbs/Breadcrumb';
import WorkspaceTabs from '@/components/Store/WorkspaceTabs';
import ConfirmModal from '@/components/Modal/ConfirmModal';
import ProductApi from '@/core/client/api/Product';
import type { AdminProduct } from '@/shared/types/product';
import { lastListPath } from '../productListState';
import ProductImagesField, { ImageItem, imageFromUrl, uploadPendingImages } from '../components/ProductImagesField';
import ProductConditions from '../components/ProductConditions';
import SocialOverlayEditor from '../components/SocialOverlayEditor';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import StockAdjustment from '../components/StockAdjustment';
import useUnsavedChangesGuard from '@/shared/client/hooks/useUnsavedChangesGuard';
import { locales } from '@/i18n/config';
import { productPath } from '@/shared/slug';
import { formatVND } from '@/shared/server/utils/utils';
import {
  BasicInfoFields,
  DescriptionFields,
  ConditionFields,
  InventoryFields,
  PricingFields,
  StatusFields,
} from '../components/ProductFormSections';
import {
  ProductFormErrors,
  ProductFormValues,
  buildProductPayload,
  emptyProductForm,
  toFormValues,
  validateProductForm,
  validateProductImages,
} from '../components/productForm';

const tabForError = (key: string) => {
  if (key === 'mainImage') return 'images';
  if (['price', 'importPrice', 'pricingReferenceMemberVnd', 'pricingReferencePreownedVnd'].includes(key))
    return 'pricing';
  if (['missingAccessories', 'defects', 'includedAccessories', 'condition', 'conditionNote'].includes(key))
    return 'conditions';
  if (['stock', 'sku', 'weight', 'dimensions', 'productionDate'].includes(key) || key.startsWith('pack'))
    return 'inventory';
  return 'basics';
};

// What the editor compares to know whether anything is unsaved: the form values and the photos (a file picked but not
// uploaded yet counts as a change).
interface EditorState {
  values: ProductFormValues;
  mainImage: ImageItem | null;
  gallery: ImageItem[];
}
// The tab each form value is edited on (for the "unsaved in …" line).
const tabOfValue = (key: keyof ProductFormValues) => {
  if (['description', 'descriptionEn', 'descriptionVi'].includes(key)) return 'description';
  if (['isArchived', 'isFeatured', 'inventoryStatus', 'supplierId', 'serviceReferenceEnabled'].includes(key))
    return 'supplierStatus';
  return tabForError(key);
};
const imageKey = (image: ImageItem | null) => (image ? (image.file ? `file:${image.preview}` : (image.url ?? '')) : '');
const changedTabs = (saved: EditorState, current: EditorState) => {
  const tabs = new Set<string>();
  for (const key of Object.keys({ ...saved.values, ...current.values }) as (keyof ProductFormValues)[])
    if (JSON.stringify(saved.values[key]) !== JSON.stringify(current.values[key])) tabs.add(tabOfValue(key));
  if (
    imageKey(saved.mainImage) !== imageKey(current.mainImage) ||
    saved.gallery.map(imageKey).join('|') !== current.gallery.map(imageKey).join('|')
  )
    tabs.add('images');
  return [...tabs];
};
// Links held by the guard carry the locale prefix; the app router adds it again.
const LOCALE_PREFIX = new RegExp(`^/(?:${locales.join('|')})(?=/|$)`);

const ProductEdit = () => {
  const router = useRouter();
  const t = useTranslations('adminProducts');
  const ux = useTranslations('commerceUX');
  const so = useTranslations('socialOverlay');
  const { user } = useCurrentUser();
  const conditions = useProductConditions();
  const [activeTab, setActiveTab] = useState('basics');
  const params = useParams<{ id: string }>();
  const productId = Number(params.id);
  const section = useSearchParams().get('section');
  const [product, setProduct] = useState<AdminProduct | null>();
  const [values, setValues] = useState<ProductFormValues>(emptyProductForm);
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [mainImage, setMainImage] = useState<ImageItem | null>(null);
  const [gallery, setGallery] = useState<ImageItem[]>([]);
  const [saving, setSaving] = useState(false);
  // Which button asked to save: stay on the product, or go back to the list afterwards.
  const [confirmingSave, setConfirmingSave] = useState<'stay' | 'list' | null>(null);
  // The state last loaded or saved: the editor is dirty while the form differs from it.
  const [saved, setSaved] = useState<EditorState | null>(null);

  // Resets the form to the stored product (initial load and after saving).
  const applyProduct = useCallback((loaded: AdminProduct) => {
    const state: EditorState = {
      values: toFormValues(loaded),
      mainImage: imageFromUrl(loaded.imageUrl),
      gallery: loaded.images.map(imageFromUrl),
    };
    setProduct(loaded);
    setValues(state.values);
    setMainImage(state.mainImage);
    setGallery(state.gallery);
    setSaved(state);
    setErrors({});
  }, []);

  const changes = useMemo(
    () => (saved ? changedTabs(saved, { values, mainImage, gallery }) : []),
    [saved, values, mainImage, gallery],
  );
  const dirty = changes.length > 0;
  const memberPrice = Number(values.pricingReferenceMemberVnd);
  const unitCost = Number(values.importPrice);
  const belowCost = memberPrice > 0 && unitCost > 0 && memberPrice < unitCost;
  const tabLabel = (tab: string) =>
    ({
      basics: t('basics'),
      conditions: t('conditionSection'),
      images: t('images'),
      pricing: t('pricing'),
      inventory: t('inventory'),
      description: ux('descriptionTab'),
      supplierStatus: 'Hiển thị',
    })[tab] ?? tab;
  const guard = useUnsavedChangesGuard(dirty, (href) => router.push(href.replace(LOCALE_PREFIX, '') || '/'));

  const load = useCallback(
    () => ProductApi.getAdminProduct(productId).then((loaded) => (loaded ? applyProduct(loaded) : setProduct(null))),
    [productId, applyProduct],
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (section === 'conditions') setActiveTab('conditions');
  }, [productId, section]);

  // Historical SKU identity is locked; quantities change through recorded stock operations.
  const uniqueUnit = product?.identityLocked === true;
  const onChange = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  // Save asks first: the button checks the form, then a confirmation names the tabs that changed.
  const requestSave = (then: 'stay' | 'list') => {
    if (validate()) setConfirmingSave(then);
  };

  const validate = () => {
    const formErrors: ProductFormErrors = validateProductForm(values, conditions.all);
    if (uniqueUnit && Number(values.stock) > (product?.stock ?? 0)) formErrors.stock = 'stockChangeRestricted';
    Object.assign(formErrors, validateProductImages(values, mainImage, conditions.all));
    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0 || !mainImage) {
      setActiveTab(tabForError(Object.keys(formErrors)[0]));
      requestAnimationFrame(() => {
        const panel = document.querySelector<HTMLElement>('.compact-admin-editor [role="tabpanel"]:not([hidden])');
        (panel?.querySelector<HTMLElement>('[aria-invalid="true"]:not([disabled])') || panel)?.focus();
      });
      return false;
    }
    return true;
  };

  const save = async (returnToList = false) => {
    if (!mainImage || !validate()) return;
    setSaving(true);
    const urls = await uploadPendingImages([mainImage, ...gallery]);
    if (urls) {
      // Keep the uploaded URLs so that a retry after a validation error does not upload the files again.
      setMainImage(imageFromUrl(urls[0]));
      setGallery(urls.slice(1).map(imageFromUrl));
    }
    const updated = urls
      ? await ProductApi.updateProduct(productId, {
          ...buildProductPayload(values, urls[0], urls.slice(1)),
          expectedStock: product?.stock,
          expectedPrice: product?.price,
        })
      : undefined;
    setSaving(false);
    setConfirmingSave(null);
    if (!updated) return;
    applyProduct(updated);
    if (returnToList) router.push(lastListPath());
  };

  if (product === undefined) {
    return (
      <div className="flex justify-center py-20">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (product === null) {
    return (
      <div className="py-20 text-center">
        <p className="mb-4">{t('notFound')}</p>
        <Link href={lastListPath()} className="font-medium text-brand-hover hover:underline">
          {t('backToList')}
        </Link>
      </div>
    );
  }

  if (product.catalogCanonicalId)
    return (
      <div className="catalog-inline-notice">
        <p>
          {t('name')}: {product.name} · SKU {product.sku}
        </p>
        <Link href={`/admin/products/${product.catalogCanonicalId}`}>
          Đã gộp vào sản phẩm #{product.catalogCanonicalId} →
        </Link>
      </div>
    );

  // A condition option: its model (name, brand, code, descriptions, box) is edited on the main listing.
  const option = false;

  return (
    <div className="compact-admin-product-page">
      <Breadcrumb pageName={t('edit')} />
      {option && product.listing && (
        <p className="compact-condition-parent">
          <span>{t('conditionOf', { name: product.listing.name })}</span>
          <Link
            href={`/admin/products/${product.listing.id}`}
            className="font-semibold text-brand-hover hover:underline"
          >
            {t('openListing')} →
          </Link>
        </p>
      )}
      {product.listingStatus === 'review' && product.isArchived && (
        <p className="admin-load-error" role="status">
          {user?.role === 'STAFF'
            ? 'Sản phẩm đang chờ quản trị viên duyệt. Bạn vẫn có thể sửa trước khi được đăng bán.'
            : 'Nhân viên đã thêm sản phẩm này. Kiểm tra thông tin, giá và ảnh, rồi bỏ chọn “Tạm ngưng” ở thẻ “Hiển thị” và lưu để đăng bán.'}
        </p>
      )}
      <div className="compact-admin-editor">
        <div className="compact-admin-editor-main">
          {Object.keys(errors).length > 0 && (
            <p className="admin-load-error" role="alert">
              {ux('formErrors', { count: Object.keys(errors).length })}
            </p>
          )}
          <fieldset disabled={saving} className="product-editor-fields">
            <WorkspaceTabs
              label={ux('editorSections')}
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                {
                  id: 'basics',
                  label: t('basics'),
                  count: Object.keys(errors).filter((key) => tabForError(key) === 'basics').length || undefined,
                  content: (
                    <BasicInfoFields
                      values={values}
                      errors={errors}
                      onChange={onChange}
                      readOnly={option}
                      withCondition={false}
                      withDescriptions={false}
                    />
                  ),
                },
                {
                  id: 'conditions',
                  label: t('conditionSection'),
                  count: Object.keys(errors).filter((key) => tabForError(key) === 'conditions').length || undefined,
                  content: (
                    <div className="compact-condition-editor">
                      <ProductConditions
                        product={product}
                        onCreated={load}
                        onEditCurrent={() => {
                          const field = document.querySelector<HTMLElement>('#condition-fields select:not(:disabled)');
                          field?.focus();
                          field?.scrollIntoView({ block: 'center', behavior: 'instant' });
                        }}
                      />
                      <section className="condition-fields" id="condition-fields">
                        <h3>{t('editingCondition', { sku: product.sku })}</h3>
                        <div className="grid gap-4 md:grid-cols-2">
                          <ConditionFields
                            values={values}
                            errors={errors}
                            onChange={onChange}
                            lockedCondition={uniqueUnit}
                          />
                        </div>
                      </section>
                    </div>
                  ),
                },
                {
                  id: 'images',
                  label: t('images'),
                  count: Object.keys(errors).filter((key) => tabForError(key) === 'images').length || undefined,
                  content: (
                    <ProductImagesField
                      mainImage={mainImage}
                      gallery={gallery}
                      onMainImageChange={setMainImage}
                      onGalleryChange={setGallery}
                      error={errors.mainImage ? t(`validation.${errors.mainImage}`) : undefined}
                    />
                  ),
                },
                {
                  id: 'socialText',
                  label: so('tab'),
                  // Saved on its own (its own button); remounted after a product save so new photos show.
                  content: (
                    <SocialOverlayEditor key={[product.imageUrl, ...product.images].join('|')} productId={productId} />
                  ),
                },
                {
                  id: 'pricing',
                  label: t('pricing'),
                  count: Object.keys(errors).filter((key) => tabForError(key) === 'pricing').length || undefined,
                  content: <PricingFields values={values} errors={errors} onChange={onChange} />,
                },
                {
                  id: 'inventory',
                  label: t('inventory'),
                  count: Object.keys(errors).filter((key) => tabForError(key) === 'inventory').length || undefined,
                  content: (
                    <div className="grid gap-6">
                      <InventoryFields
                        values={values}
                        errors={errors}
                        onChange={onChange}
                        readOnly={option}
                        maxStock={uniqueUnit ? product.stock : undefined}
                      />
                      {/* Admins correct the stock here; staff and partner listings cannot. */}
                      {user?.role !== 'STAFF' && !product.partnerId && (
                        <StockAdjustment
                          product={product}
                          onAdjusted={(stock) => {
                            // Recorded on its own: the new quantity is the saved one, not an unsaved change.
                            setProduct({ ...product, stock });
                            onChange('stock', String(stock));
                            setSaved((current) =>
                              current ? { ...current, values: { ...current.values, stock: String(stock) } } : current,
                            );
                          }}
                        />
                      )}
                    </div>
                  ),
                },
                {
                  id: 'description',
                  label: ux('descriptionTab'),
                  content: <DescriptionFields values={values} errors={errors} onChange={onChange} readOnly={option} />,
                },
                {
                  id: 'supplierStatus',
                  label: 'Hiển thị',
                  content: (
                    <div className="grid gap-6">
                      <StatusFields values={values} onChange={onChange} />
                    </div>
                  ),
                },
              ]}
            />
          </fieldset>
          <div className="admin-editor-actions product-editor-actions">
            <div className="product-editor-meta">
              {!product.isArchived && product.listingStatus !== 'review' && (
                <a
                  href={`/vi${productPath(product)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="product-editor-storefront"
                >
                  Xem trên cửa hàng ↗
                </a>
              )}
              <span className={`product-editor-state${dirty ? ' is-dirty' : ''}`} role="status">
                {dirty ? `Chưa lưu: ${changes.map(tabLabel).join(', ')}` : 'Đã lưu mọi thay đổi'}
              </span>
            </div>
            <div className="product-editor-buttons">
              <button
                type="button"
                onClick={() => guard.leave(lastListPath())}
                disabled={saving}
                className="rounded-md border border-stroke px-5 py-2 font-medium dark:border-strokedark"
              >
                Thoát
              </button>
              <button
                type="button"
                onClick={() => requestSave('stay')}
                disabled={saving || !dirty}
                title={dirty ? undefined : 'Chưa có thay đổi nào để lưu'}
                className="rounded-md bg-brand px-5 py-2 font-semibold text-brand-ink hover:bg-brand-hover disabled:opacity-60"
              >
                {saving ? t('saving') : t('save')}
              </button>
              <button
                type="button"
                onClick={() => requestSave('list')}
                disabled={saving || !dirty}
                title={dirty ? 'Lưu rồi quay lại đúng danh sách đang xem' : 'Chưa có thay đổi nào để lưu'}
                className="rounded-md bg-brand px-5 py-2 font-semibold text-brand-ink hover:bg-brand-hover disabled:opacity-60"
              >
                Lưu và về danh sách
              </button>
            </div>
          </div>
        </div>
      </div>

      <ProductOwnership productId={productId} verifiedAt={product.ownershipVerifiedAt} />
      <ConfirmModal
        open={confirmingSave !== null}
        title="Lưu thay đổi?"
        message={
          <>
            <p>
              Lưu thay đổi của <strong>{product.name}</strong> ở: {changes.map(tabLabel).join(', ')}.
            </p>
            {belowCost && (
              <p className="mt-2 font-semibold text-danger">
                Giá bán S {formatVND(memberPrice, 'vi')} thấp hơn giá vốn H {formatVND(unitCost, 'vi')}: mỗi chiếc lỗ{' '}
                {formatVND(unitCost - memberPrice, 'vi')}.
              </p>
            )}
            {values.isArchived !== saved?.values.isArchived && (
              <p className="mt-2">
                {values.isArchived ? 'Sản phẩm sẽ bị ẩn khỏi cửa hàng.' : 'Sản phẩm sẽ hiện lại trên cửa hàng.'}
              </p>
            )}
          </>
        }
        confirmLabel={confirmingSave === 'list' ? 'Lưu và về danh sách' : 'Lưu'}
        onConfirm={() => save(confirmingSave === 'list')}
        onClose={() => {
          if (!saving) setConfirmingSave(null);
        }}
      />
      <ConfirmModal
        open={guard.pendingHref !== null}
        title="Thoát mà không lưu?"
        message={`Các thay đổi ở ${changes.map(tabLabel).join(', ')} chưa được lưu và sẽ bị huỷ.`}
        confirmLabel="Huỷ thay đổi và thoát"
        danger
        onConfirm={guard.discardAndLeave}
        onClose={guard.stay}
      />
    </div>
  );
};

export default ProductEdit;
