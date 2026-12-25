import type { operations } from '@mu/api-client';
import { Checkbox, FormPageSection, Switch } from '@mu/ui';
import type { ReactNode } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { type Category, loadCategories } from '../../categories/utils/categories';
import { ConditionPicker } from '../../conditions/components/condition-picker';
import { type ConditionNode, ITEM_TYPE_OPTIONS, loadConditionNodes } from '../../conditions/utils/condition-tree';
import { INVENTORY_STATUS_LABELS, type InventoryStatus } from '../utils/product';
import { type DraftErrors, hasBox, type IProductDraft } from '../utils/product-draft';

export type Supplier =
  operations['SupplierController_options_v1']['responses'][200]['content']['application/json'][number];

/** What the form offers to choose from. */
export interface IProductChoices {
  readonly nodes: readonly ConditionNode[];
  readonly categories: readonly Category[];
  readonly suppliers: readonly Supplier[];
}

export const loadSuppliers = async (): Promise<readonly Supplier[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/suppliers/options'));

export const loadProductChoices = async (): Promise<IProductChoices> => {
  const [nodes, categories, suppliers] = await Promise.all([loadConditionNodes(), loadCategories(), loadSuppliers()]);
  return { nodes, categories, suppliers };
};

const INVENTORY_STATUSES: readonly InventoryStatus[] = ['available', 'quarantine', 'donation_pending', 'recycle'];
const INVENTORY_STATUS_OPTIONS = INVENTORY_STATUSES.map((value) => ({
  value,
  label: INVENTORY_STATUS_LABELS[value],
}));

const MAX_LINE_LENGTH = 255;
const MAX_TEXT_LENGTH = 20_000;

const BOX_FIELDS = [
  ['lengthCm', 'Dài (cm)'],
  ['widthCm', 'Rộng (cm)'],
  ['heightCm', 'Cao (cm)'],
  ['weightGram', 'Nặng (g)'],
] as const;

const DESCRIPTIONS = [
  ['descriptionVi', 'Mô tả tiếng Việt'],
  ['descriptionEn', 'Mô tả tiếng Anh'],
  ['description', 'Mô tả mặc định'],
] as const;

interface IProductFieldsProps {
  readonly draft: IProductDraft;
  readonly onChange: (change: Partial<IProductDraft>) => void;
  readonly errors: DraftErrors;
  readonly choices: IProductChoices;
  readonly pictures: ReactNode;
  /** What follows from the price; only for a product the server knows. */
  readonly prices?: ReactNode;
  readonly isIdentityLocked?: boolean;
  /** Staff prepare a product; an admin puts it on sale. */
  readonly canPublish: boolean;
}

export const ProductFields = ({
  draft,
  onChange,
  errors,
  choices: { nodes, categories, suppliers },
  pictures,
  prices,
  isIdentityLocked = false,
  canPublish,
}: IProductFieldsProps) => (
  <>
    <FormPageSection title="Thông tin mẫu">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Tên sản phẩm"
          isRequired
          maxLength={MAX_LINE_LENGTH}
          value={draft.name}
          error={errors.name}
          onValueChange={(name) => {
            onChange({ name });
          }}
        />
        <TextField
          label="Thương hiệu"
          isRequired
          maxLength={MAX_LINE_LENGTH}
          value={draft.brandName}
          error={errors.brandName}
          onValueChange={(brandName) => {
            onChange({ brandName });
          }}
        />
        <TextField
          label="Mã mẫu"
          value={draft.modelCode}
          onValueChange={(modelCode) => {
            onChange({ modelCode });
          }}
        />
        <TextField
          label="Tỉ lệ"
          placeholder="1/100"
          value={draft.scale}
          onValueChange={(scale) => {
            onChange({ scale });
          }}
        />
        <SelectField
          label="Nhóm sản phẩm"
          emptyLabel="Không phân loại"
          options={categories.map(({ id, name }) => ({ value: String(id), label: name }))}
          value={draft.categoryId}
          onValueChange={(categoryId) => {
            onChange({ categoryId });
          }}
        />
        <SelectField
          label="Nhà cung cấp"
          emptyLabel="Không chọn"
          options={suppliers.map(({ id, name }) => ({ value: String(id), label: name }))}
          value={draft.supplierId}
          onValueChange={(supplierId) => {
            onChange({ supplierId });
          }}
        />
      </div>
    </FormPageSection>

    <FormPageSection
      title="Loại hàng và tình trạng"
      description="Mỗi tổ hợp của một mẫu là một sản phẩm riêng, có SKU, giá và tồn kho riêng."
    >
      <div className="flex flex-col gap-5">
        {isIdentityLocked ? (
          <Alert tone="info">
            Sản phẩm đã có tồn kho hoặc lịch sử nên giữ nguyên loại hàng và tình trạng. Với tình trạng khác, hãy thêm tổ
            hợp ở cuối trang.
          </Alert>
        ) : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Loại hàng"
            options={ITEM_TYPE_OPTIONS}
            isDisabled={isIdentityLocked}
            value={draft.itemType}
            onValueChange={(itemType) => {
              onChange({ itemType: itemType || 'new', conditionNodeIds: [] });
            }}
          />
          {draft.itemType === 'preowned' ? (
            <TextField
              label="Độ mới 2hand (%)"
              type="number"
              min={1}
              max={100}
              hint="Để trống thì khách không thấy độ mới."
              value={draft.conditionPercent}
              error={errors.conditionPercent}
              onValueChange={(conditionPercent) => {
                onChange({ conditionPercent });
              }}
            />
          ) : null}
        </div>
        <ConditionPicker
          nodes={nodes}
          itemType={draft.itemType}
          chosenIds={draft.conditionNodeIds}
          isDisabled={isIdentityLocked}
          onChange={(conditionNodeIds) => {
            onChange({ conditionNodeIds });
          }}
        />
        <TextAreaField
          label="Ghi chú tình trạng"
          hint="Khách thấy ghi chú này; nó không tạo tổ hợp mới."
          rows={2}
          value={draft.conditionNote}
          onValueChange={(conditionNote) => {
            onChange({ conditionNote });
          }}
        />
      </div>
    </FormPageSection>

    <FormPageSection title="Hình ảnh" description="Hàng 2hand cần ảnh thật đã tải lên trước khi bán.">
      {pictures}
    </FormPageSection>

    <FormPageSection title="Giá" description="Chỉ nhập giá bán thực. Máy chủ tính giá web và giá thu từ giá này.">
      <div className="flex flex-col gap-5">
        <MoneyField
          label="Giá bán thực S"
          isRequired
          hint="Giá thành viên khách trả."
          className="sm:max-w-sm"
          valueVnd={draft.sellingPriceVnd}
          error={errors.sellingPriceVnd}
          onValueVndChange={(sellingPriceVnd) => {
            onChange({ sellingPriceVnd });
          }}
        />
        {prices}
      </div>
    </FormPageSection>

    <FormPageSection
      title="Mã hàng và đóng gói"
      description="Hộp khi giao, chưa tính lớp bọc, dùng để tính phí vận chuyển. Để trống cả bốn ô thì dùng hộp mặc định."
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="SKU"
            isRequired
            value={draft.sku}
            error={errors.sku}
            onValueChange={(sku) => {
              onChange({ sku });
            }}
          />
          <TextField
            label="Ngày nhập"
            type="date"
            hint="Chỉ nhân viên thấy. Để trống: ngày thêm sản phẩm."
            value={draft.receivedOn}
            onValueChange={(receivedOn) => {
              onChange({ receivedOn });
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          {BOX_FIELDS.map(([key, label]) => (
            <TextField
              key={key}
              label={label}
              type="number"
              min={1}
              value={draft[key]}
              error={errors[key]}
              onValueChange={(value) => {
                onChange({ [key]: value });
              }}
            />
          ))}
        </div>
        <Checkbox
          label="Hộp dễ móp, không chồng hàng nặng lên"
          disabled={!hasBox(draft)}
          checked={draft.isFragile}
          onCheckedChange={(checked) => {
            onChange({ isFragile: checked === true });
          }}
        />
        <Checkbox
          label="Được đặt nghiêng hoặc dựng đứng"
          disabled={!hasBox(draft)}
          checked={draft.isTurnable}
          onCheckedChange={(checked) => {
            onChange({ isTurnable: checked === true });
          }}
        />
      </div>
    </FormPageSection>

    <FormPageSection title="Mô tả">
      <div className="flex flex-col gap-5">
        {DESCRIPTIONS.map(([key, label]) => (
          <TextAreaField
            key={key}
            label={label}
            rows={4}
            maxLength={MAX_TEXT_LENGTH}
            value={draft[key]}
            onValueChange={(value) => {
              onChange({ [key]: value });
            }}
          />
        ))}
      </div>
    </FormPageSection>

    <FormPageSection title="Hiển thị">
      <div className="flex flex-col gap-5">
        <SelectField
          label="Trạng thái kho"
          className="sm:max-w-sm"
          hint={
            draft.inventoryStatus === 'available' ? undefined : 'Sản phẩm đang tạm giữ và không hiển thị trên cửa hàng.'
          }
          options={INVENTORY_STATUS_OPTIONS}
          value={draft.inventoryStatus}
          onValueChange={(inventoryStatus) => {
            onChange({ inventoryStatus: inventoryStatus || 'available' });
          }}
        />
        <Switch
          label="Dùng giá đã duyệt để báo giá thu mua, trade và cầm cố"
          checked={draft.isServiceReference}
          onCheckedChange={(isServiceReference) => {
            onChange({ isServiceReference });
          }}
        />
        <Switch
          label="Nổi bật"
          description="Hiển thị trong bộ sưu tập trang chủ."
          checked={draft.isFeatured}
          onCheckedChange={(isFeatured) => {
            onChange({ isFeatured });
          }}
        />
        {canPublish ? (
          <Switch
            label="Đang bán"
            description="Tắt để ẩn sản phẩm khỏi cửa hàng."
            checked={!draft.isArchived}
            onCheckedChange={(isOnSale) => {
              onChange({ isArchived: !isOnSale });
            }}
          />
        ) : (
          <Alert tone="info">Sản phẩm sẽ chờ quản trị viên duyệt trước khi được đăng bán.</Alert>
        )}
      </div>
    </FormPageSection>
  </>
);
