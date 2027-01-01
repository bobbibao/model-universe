import { Button, FormPageSection, Icon, IconButton, Image, Switch, useToast } from '@mu/ui';
import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusHeading, focusWhenLost } from '../../../lib/focus/focus-management';
import { ProductPicker } from '../../products/components/product-picker';
import { type IPicture, pictureOf, uploadPictures } from '../../products/utils/pictures';
import type { ProductRow } from '../../products/utils/product';
import {
  addGift,
  describeGiftCondition,
  GIFT_MIN_ORDER_MAX_VND,
  GIFT_NAME_MAX,
  GIFT_PRODUCT_MAX,
  GIFT_STOCK_MAX,
  type Gift,
  type GiftProduct,
  giftProblemOf,
  parseGiftQuantity,
  updateGift,
} from '../utils/gift';
import { type GiftGroups, groupsOf, isSameGroups, NO_GROUPS } from '../utils/gift-groups';
import { GiftGroupFields } from './gift-groups';
import { GiftPicture } from './gift-picture';

const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp';

const isPartnerProduct = ({ partnerId }: ProductRow): boolean => partnerId !== null;
const productDetailOf = ({ partnerId }: ProductRow): string =>
  partnerId === null ? 'Hàng cửa hàng' : 'Hàng của đối tác';

const initialProductsOf = (gift: Gift | undefined): readonly GiftProduct[] => {
  if (!gift) return [];
  const byId = new Map(gift.products.map((product) => [product.id, product]));
  return gift.productIds.map((id) => byId.get(id) ?? { id, name: `Sản phẩm #${id}`, imageUrl: '' });
};

export type GiftFormStatus = 'clean' | 'dirty' | 'saving';

interface IGiftFormSectionProps {
  /** Omitted when creating a new gift. */
  readonly gift?: Gift | undefined;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
  readonly onStatusChange: (status: GiftFormStatus) => void;
}

/** Creates a gift (with initial stock) or edits an existing gift's terms (without stock). */
export const GiftFormSection = ({ gift, onClose, onSaved, onStatusChange }: IGiftFormSectionProps) => {
  const isNew = gift === undefined;
  const pictureInputId = useId();
  const section = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();

  const [name, setName] = useState(gift?.name ?? '');
  const [picture, setPicture] = useState<IPicture | null>(() => (gift?.imageUrl ? { url: gift.imageUrl } : null));
  const [minOrderVnd, setMinOrderVnd] = useState<number | null>(() =>
    gift && gift.minOrderVnd > 0 ? gift.minOrderVnd : null,
  );
  const [selectedProducts, setSelectedProducts] = useState<readonly GiftProduct[]>(() => initialProductsOf(gift));
  const [groups, setGroups] = useState<GiftGroups>(() => (gift ? groupsOf(gift) : NO_GROUPS));
  const [isPerItem, setIsPerItem] = useState(gift?.isPerItem ?? false);
  const [isActive, setIsActive] = useState(gift?.isActive ?? true);
  const [initialStock, setInitialStock] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [refusalReason, setRefusalReason] = useState<string>();
  const [statusMessage, setStatusMessage] = useState<string>();

  useEffect(() => {
    focusHeading(section);
  }, []);

  const hasChanges =
    name !== (gift?.name ?? '') ||
    initialStock !== '' ||
    (picture?.url ?? '') !== (gift?.imageUrl ?? '') ||
    (minOrderVnd ?? 0) !== (gift?.minOrderVnd ?? 0) ||
    isPerItem !== (gift?.isPerItem ?? false) ||
    isActive !== (gift?.isActive ?? true) ||
    !isSameGroups(groups, gift ?? NO_GROUPS) ||
    selectedProducts.length !== (gift?.productIds.length ?? 0) ||
    selectedProducts.some(({ id }, index) => id !== gift?.productIds[index]);

  useEffect(() => {
    onStatusChange(isBusy ? 'saving' : hasChanges ? 'dirty' : 'clean');
  }, [hasChanges, isBusy, onStatusChange]);

  const trimmedName = name.trim();
  const parsedStock = parseGiftQuantity(initialStock);

  const errors = {
    name:
      trimmedName.length === 0
        ? 'Nhập tên quà tặng.'
        : trimmedName.length > GIFT_NAME_MAX
          ? `Tên quà tặng tối đa ${GIFT_NAME_MAX} ký tự.`
          : undefined,
    stock:
      isNew && parsedStock === undefined
        ? `Nhập số nguyên từ 0 đến ${GIFT_STOCK_MAX.toLocaleString('vi-VN')}.`
        : undefined,
    minOrderVnd:
      minOrderVnd !== null && minOrderVnd > GIFT_MIN_ORDER_MAX_VND
        ? `Giá trị đơn tối thiểu không được vượt quá ${GIFT_MIN_ORDER_MAX_VND.toLocaleString('vi-VN')} ₫.`
        : undefined,
    products: selectedProducts.length > GIFT_PRODUCT_MAX ? `Chọn tối đa ${GIFT_PRODUCT_MAX} sản phẩm.` : undefined,
  };
  const addProducts = (products: readonly ProductRow[]) => {
    const added = products.map(({ id, name, imageUrl }) => ({ id, name, imageUrl }));
    setSelectedProducts((current) => [...current, ...added]);
    const label = products.length === 1 ? products[0]?.name : `${products.length} sản phẩm`;
    setStatusMessage(`Đã thêm ${label} vào điều kiện tặng.`);
  };
  const shownErrors = isChecked ? errors : undefined;
  const displayProblem = giftProblemOf(problem, refusalReason);

  const conditionPreview = describeGiftCondition({
    minOrderVnd: minOrderVnd ?? 0,
    productIds: selectedProducts.map(({ id }) => id),
    ...groups,
    isPerItem,
  });

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (picture?.file && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(picture.url);
    setPicture(pictureOf(file));
  };

  const removePicture = (): void => {
    if (picture?.file && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(picture.url);
    setPicture(null);
    focusWhenLost(section);
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    setRefusalReason(undefined);
    if (Object.values(errors).some(Boolean)) {
      focusFirstError(form);
      return;
    }

    const { isDone, reason } = await write(async () => {
      let imageUrl: string | null = null;
      if (picture) {
        if (picture.file) {
          const [uploaded] = await uploadPictures([picture]);
          const uploadedUrl = uploaded?.url.trim() ?? '';
          imageUrl = uploadedUrl.length > 0 ? uploadedUrl : null;
          if (imageUrl) setPicture({ url: imageUrl });
        } else {
          imageUrl = picture.url;
        }
      }

      const terms = {
        name: trimmedName,
        imageUrl,
        minOrderVnd: minOrderVnd ?? 0,
        productIds: selectedProducts.map(({ id }) => id),
        ...groups,
        isPerItem,
        isActive,
      };

      if (isNew) {
        const body = { ...terms, stock: parsedStock ?? 0 };
        await addGift(body, headersFor(body));
      } else {
        await updateGift(gift.id, terms);
      }

      await onSaved();
    });

    if (!isDone) {
      setRefusalReason(reason);
      return;
    }

    notify({ tone: 'success', title: isNew ? `Đã thêm quà tặng ${trimmedName}.` : `Đã lưu quà tặng ${trimmedName}.` });
    onClose();
  };

  return (
    <FormPageSection
      ref={section}
      title={isNew ? 'Thêm quà tặng kèm' : `Sửa quà tặng: ${gift.name}`}
      description={
        isNew
          ? 'Nhập tên, ảnh tùy chọn, điều kiện áp dụng và tồn kho ban đầu.'
          : 'Thay đổi thông tin và điều kiện áp dụng. Tồn kho được cập nhật riêng ở mục Tồn kho.'
      }
      actions={
        <Button variant="ghost" size="sm" disabled={isBusy} onClick={onClose}>
          Đóng
        </Button>
      }
    >
      {statusMessage ? (
        <p role="status" className="sr-only">
          {statusMessage}
        </p>
      ) : null}
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-5"
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type === 'search') {
            event.preventDefault();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
          <TextField
            label="Tên quà tặng"
            disabled={isBusy}
            isRequired
            maxLength={GIFT_NAME_MAX}
            value={name}
            error={shownErrors?.name}
            onValueChange={setName}
          />
          {isNew ? (
            <TextField
              label="Tồn kho ban đầu"
              disabled={isBusy}
              isRequired
              inputMode="numeric"
              autoComplete="off"
              hint="Số lượng quà hiện có sẵn để tặng."
              value={initialStock}
              error={shownErrors?.stock}
              onValueChange={setInitialStock}
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-ink dark:text-white">Ảnh quà tặng (tùy chọn)</p>
          <div className="flex flex-wrap items-center gap-4">
            <GiftPicture imageUrl={picture?.url ?? null} alt={trimmedName || 'Ảnh quà tặng'} size="lg" />
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="secondary" size="sm" disabled={isBusy}>
                <label
                  htmlFor={pictureInputId}
                  className="cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
                >
                  {picture ? 'Đổi ảnh' : 'Chọn ảnh'}
                  <input
                    id={pictureInputId}
                    type="file"
                    accept={ACCEPTED_IMAGES}
                    disabled={isBusy}
                    aria-label={picture ? 'Đổi ảnh quà tặng' : 'Chọn ảnh quà tặng'}
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              </Button>
              {picture ? (
                <Button variant="ghost" size="sm" disabled={isBusy} onClick={removePicture}>
                  Bỏ ảnh
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <fieldset
          disabled={isBusy}
          className="flex min-w-0 flex-col gap-4 border-t border-ivory-line pt-4 dark:border-strokedark"
        >
          <legend className="text-sm font-semibold text-ink dark:text-white">Điều kiện tặng</legend>
          <p className="text-sm text-muted dark:text-bodydark">
            Áp dụng: <span className="font-medium text-ink dark:text-white">{conditionPreview}</span>
          </p>

          <MoneyField
            label="Giá trị đơn tối thiểu"
            hint="Để trống hoặc 0 để áp dụng cho mọi đơn hàng. Có thể kết hợp cùng sản phẩm bên dưới."
            valueVnd={minOrderVnd}
            error={shownErrors?.minOrderVnd}
            onValueVndChange={(next) => {
              setMinOrderVnd(next !== null && next > 0 ? next : null);
            }}
          />

          <GiftGroupFields groups={groups} onChange={setGroups} />

          <div className="flex flex-col gap-3">
            <ProductPicker
              label="Sản phẩm áp dụng (tùy chọn)"
              error={shownErrors?.products}
              takenIds={selectedProducts.map(({ id }) => id)}
              isBlocked={isPartnerProduct}
              detailOf={productDetailOf}
              bulk={{ limit: GIFT_PRODUCT_MAX, onPick: addProducts }}
              onPick={(product) => {
                addProducts([product]);
              }}
            />
            <p className="text-xs text-muted dark:text-bodydark">
              Chỉ chọn được hàng của cửa hàng. Chọn thêm từng sản phẩm ngoài nhóm, hoặc để trống cả hai mục để áp dụng
              cho mọi sản phẩm của cửa hàng.
            </p>
            {selectedProducts.length > 0 ? (
              <ul
                aria-label="Sản phẩm áp dụng đã chọn"
                className="rounded-2xl border border-mist-line divide-y divide-ivory-line dark:divide-strokedark"
              >
                {selectedProducts.map((product) => (
                  <li key={product.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <div className="flex min-w-0 items-center gap-3">
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          alt=""
                          fit="contain"
                          className="size-full"
                          containerClassName="size-8 shrink-0 rounded-[4px] bg-cream-soft dark:bg-boxdark-2"
                        />
                      ) : null}
                      <span className="min-w-0 font-medium wrap-anywhere">{product.name}</span>
                    </div>
                    <IconButton
                      aria-label={`Bỏ ${product.name}`}
                      disabled={isBusy}
                      onClick={() => {
                        setSelectedProducts((current) => current.filter(({ id }) => id !== product.id));
                        setStatusMessage(`Đã bỏ ${product.name} khỏi điều kiện tặng.`);
                        focusWhenLost(section);
                      }}
                    >
                      <Icon name="close" size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Switch
              label="Tặng theo từng chiếc"
              description="Bật để tặng mỗi sản phẩm đủ điều kiện một quà; tắt để tặng một quà mỗi đơn."
              checked={isPerItem}
              disabled={isBusy}
              onCheckedChange={setIsPerItem}
            />
            <Switch
              label="Đang tặng"
              description="Tắt để ngừng tự động tặng quà này cho các đơn hàng mới."
              checked={isActive}
              disabled={isBusy}
              onCheckedChange={setIsActive}
            />
          </div>
        </fieldset>

        {displayProblem ? <Alert>{displayProblem}</Alert> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={isBusy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" isLoading={isBusy}>
            {isNew ? 'Lưu quà tặng' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormPageSection>
  );
};
