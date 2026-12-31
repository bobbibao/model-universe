'use client';

import { useTranslations } from 'next-intl';
import { useProductConditions } from '@/shared/client/hooks/useProductConditions';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';

import ProductPicker from '@/core/client/features/inventory/components/ProductPicker';
import Breadcrumb from '@/components/Breadcrumbs/Breadcrumb';
import Stepper from '@/components/Stepper/Stepper';
import ProductApi from '@/core/client/api/Product';
import { formatVND } from '@/shared/server/utils/utils';
import { lastListPath } from '../productListState';
import ProductImagesField from '../components/ProductImagesField';
import { type ImageItem, imageFromUrl, uploadPendingImages } from '../productPhotos';
import { BasicInfoFields, InventoryFields, PricingFields } from '../components/ProductFormSections';
import {
  ProductFormErrors,
  ProductFormValues,
  buildProductPayload,
  emptyProductForm,
  validateBasics,
  validateInventory,
  validatePricing,
  validateProductImages,
} from '../components/productForm';

const ProductCreate = () => {
  const router = useRouter();
  const t = useTranslations('adminProducts');
  const ux = useTranslations('commerceUX');
  const conditions = useProductConditions();
  const { user } = useCurrentUser();
  const bodyRef = useRef<HTMLFieldSetElement>(null);
  const steps = [...['basics', 'images', 'pricing', 'inventory'].map((key) => t(key)), t('review')];
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<ProductFormValues>(emptyProductForm);
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [mainImage, setMainImage] = useState<ImageItem | null>(null);
  const [gallery, setGallery] = useState<ImageItem[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);
  const focusInvalid = () =>
    requestAnimationFrame(() => {
      (
        bodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not([disabled])') || bodyRef.current
      )?.focus();
    });

  const onChange = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const validateStep = (index: number): ProductFormErrors => {
    if (index === 0) return validateBasics(values, conditions.all);
    if (index === 1) return validateProductImages(values, mainImage, conditions.all);
    if (index === 2) return validatePricing(values);
    if (index === 3) return validateInventory(values, conditions.all);
    return {};
  };

  const next = () => {
    const stepErrors = validateStep(step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length === 0) setStep(step + 1);
    else focusInvalid();
  };

  const finish = async () => {
    // Re-check every step in case an earlier one was changed after moving on.
    for (let index = 0; index < steps.length; index++) {
      const stepErrors = validateStep(index);
      if (Object.keys(stepErrors).length > 0) {
        setErrors(stepErrors);
        setStep(index);
        focusInvalid();
        return;
      }
    }
    setSaving(true);
    const urls = await uploadPendingImages([mainImage as ImageItem, ...gallery]);
    if (urls) {
      // Keep the uploaded URLs so that a retry after a validation error does not upload the files again.
      setMainImage(imageFromUrl(urls[0]));
      setGallery(urls.slice(1).map(imageFromUrl));
    }
    const product = urls
      ? await ProductApi.createProduct(buildProductPayload(values, urls[0], urls.slice(1)))
      : undefined;
    setSaving(false);
    if (product) router.push('/admin/products');
  };

  return (
    <div className="compact-admin-create-page">
      <Breadcrumb pageName={t('create')} />
      <details className="catalog-inline-notice mb-4">
        <summary>Thêm tổ hợp từ mẫu đã có?</summary>
        <p>Chọn sản phẩm gốc để kế thừa thông tin mẫu và ảnh.</p>
        <ProductPicker
          value={null}
          excludeIds={[]}
          onChange={(product) => router.push(`/admin/products/${product.id}?section=conditions&create=1`)}
        />
      </details>
      <div className="compact-admin-create-card rounded-sm border border-stroke bg-white shadow-default dark:border-strokedark dark:bg-boxdark">
        <div className="compact-create-stepper">
          <Stepper steps={steps} currentStep={step} />
        </div>

        {Object.keys(errors).length > 0 && (
          <p className="admin-load-error compact-create-errors" role="alert">
            {ux('formErrors', { count: Object.keys(errors).length })}
          </p>
        )}
        <fieldset
          disabled={saving}
          className="compact-create-body"
          ref={bodyRef}
          tabIndex={-1}
          role="group"
          aria-label={steps[step]}
        >
          {step === 0 && <BasicInfoFields values={values} errors={errors} onChange={onChange} />}
          {step === 1 && (
            <ProductImagesField
              mainImage={mainImage}
              gallery={gallery}
              onMainImageChange={setMainImage}
              onGalleryChange={setGallery}
              error={errors.mainImage ? t(`validation.${errors.mainImage}`) : undefined}
            />
          )}
          {step === 2 && <PricingFields values={values} errors={errors} onChange={onChange} />}
          {step === 3 && <InventoryFields values={values} errors={errors} onChange={onChange} />}
          {step === 4 && (
            <div className="flex flex-col gap-6">
              <div className="rounded-md bg-gray-2 p-5 dark:bg-meta-4">
                <h3 className="mb-3 font-semibold text-black dark:text-white">{t('review')}</h3>
                <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="inline text-body">{t('name')}</dt>
                    <dd className="inline font-medium">{values.name}</dd>
                  </div>
                  <div>
                    <dt className="inline text-body">{t('brand')}</dt>
                    <dd className="inline font-medium">{values.brandName}</dd>
                  </div>
                  <div>
                    <dt className="inline text-body">{t('price')}</dt>
                    <dd className="inline font-medium">
                      {/* A new product sells at S until a real list price R is approved. */}
                      {values.pricingReferenceMemberVnd && formatVND(Number(values.pricingReferenceMemberVnd), 'vi')}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-body">{t('stock')}</dt>
                    <dd className="inline font-medium">{values.stock}</dd>
                  </div>
                  <div>
                    <dt className="inline text-body">{t('imageCount')}</dt>
                    <dd className="inline font-medium">{(mainImage ? 1 : 0) + gallery.length}</dd>
                  </div>
                </dl>
              </div>
              {user?.role === 'STAFF' ? (
                <p className="text-sm text-body">
                  Sản phẩm sẽ chờ quản trị viên duyệt trước khi được đăng bán.
                </p>
              ) : (
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 accent-brand-hover"
                    checked={values.isArchived}
                    onChange={(event) => onChange('isArchived', event.target.checked)}
                  />
                  <span>
                    <span className="block font-medium text-black dark:text-white">{t('archived')}</span>
                    <span className="text-sm text-body">{t('hiddenNote')}</span>
                  </span>
                </label>
              )}
            </div>
          )}
        </fieldset>
        <div className="admin-editor-actions mt-8 flex flex-wrap justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push(lastListPath())}
            disabled={saving}
            className="rounded-md px-4 py-2 font-medium text-body hover:underline"
          >
            {t('exit')}
          </button>
          <div className="flex gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                disabled={saving}
                className="rounded-md border border-stroke px-5 py-2 font-medium dark:border-strokedark"
              >
                {t('back')}
              </button>
            )}
            {step < steps.length - 1 ? (
              <button
                type="button"
                onClick={next}
                className="rounded-md bg-brand px-5 py-2 font-semibold text-brand-ink hover:bg-brand-hover"
              >
                {t('next')}
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                disabled={saving}
                className="rounded-md bg-brand px-5 py-2 font-semibold text-brand-ink hover:bg-brand-hover disabled:opacity-60"
              >
                {saving ? t('saving') : t('finish')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductCreate;
