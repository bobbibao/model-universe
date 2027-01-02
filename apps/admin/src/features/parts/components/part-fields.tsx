import { Checkbox, FormPageSection } from '@mu/ui';
import type { ReactNode } from 'react';
import { DateTimeField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import type { PartRights } from '../../session/utils/session';
import { STOCK_SOURCES } from '../../stock/utils/stock-source';
import {
  categoryOptions,
  conditionOptions,
  optionsOf,
  pathNameOf,
  type PartCategory,
  type PartCondition,
  type PartStatus,
  SEVERITIES,
  STATUSES,
} from '../utils/part';
import type { IPartDraft, PartErrors } from '../utils/part-draft';
import { nameWithout } from '../utils/part-name';
import { partFieldId } from '../utils/part-problems';
import { ExtraCategories } from './extra-categories';
import { ModelPicker } from './model-picker';

const SOURCE_OPTIONS = optionsOf(STOCK_SOURCES);
const SEVERITY_OPTIONS = optionsOf(SEVERITIES);
const BOX_FIELDS = [
  ['lengthCm', 'Dài (cm)'],
  ['widthCm', 'Rộng (cm)'],
  ['heightCm', 'Cao (cm)'],
  ['weightGram', 'Nặng (g)'],
] as const;

interface IPartFieldsProps {
  readonly draft: IPartDraft;
  readonly errors: PartErrors;
  readonly categories: readonly PartCategory[];
  readonly conditions: readonly PartCondition[];
  readonly rights: PartRights;
  /** `null` for one that is being added. */
  readonly savedStatus: PartStatus | null;
  readonly isSkuFixed?: boolean;
  readonly pictures: ReactNode;
  /** What follows from the price and the cost. */
  readonly figures?: ReactNode;
  readonly onChange: (change: Partial<IPartDraft>) => void;
}

/** Once a part was on sale, whoever is no admin changes only photos, texts and models: the server says the same. */
export const PartFields = ({
  draft,
  errors,
  categories,
  conditions,
  rights,
  savedStatus,
  isSkuFixed = false,
  pictures,
  figures,
  onChange,
}: IPartFieldsProps) => {
  const { isManager, canMoveStock } = rights;
  const isSheetLocked = !isManager && savedStatus !== null && savedStatus !== 'draft';
  const condition = conditions.find(({ id }) => String(id) === draft.conditionId);
  const hasDefect = Boolean(draft.defectPlace || draft.defectSeverity || draft.defectEffect);
  const statuses = (['draft', 'selling', 'hidden', 'discontinued'] as const).filter(
    (status) => status !== 'draft' || savedStatus === null || savedStatus === 'draft',
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <FormPageSection title="Thông tin chính" className="p-4 sm:p-5">
          <fieldset disabled={isSheetLocked} className="grid gap-3.5 sm:grid-cols-2">
            <TextField
              className="sm:col-span-2"
              id={partFieldId('name')}
              label="Tên đồ lẻ"
              isRequired
              maxLength={255}
              value={draft.name}
              error={errors.name}
              onValueChange={(name) => {
                onChange({ name });
              }}
            />
            <SelectField
              id={partFieldId('categoryId')}
              label="Danh mục chính"
              isRequired
              placeholder="Chọn danh mục"
              hint="Mã của nhóm gốc nằm trong SKU."
              isDisabled={isSheetLocked}
              options={categoryOptions(categories, draft.categoryId ? [Number(draft.categoryId)] : [])}
              value={draft.categoryId}
              error={errors.categoryId}
              onValueChange={(categoryId) => {
                onChange({ categoryId });
              }}
            />
            <TextField
              id={partFieldId('sku')}
              label="SKU"
              hint={isSkuFixed ? 'Đã có đơn hoặc phiếu kho nên không đổi được.' : 'Để trống thì hệ thống tự đặt.'}
              disabled={!isManager || isSkuFixed}
              maxLength={64}
              value={draft.sku}
              error={errors.sku}
              onValueChange={(sku) => {
                onChange({ sku });
              }}
            />
            <div id={partFieldId('extraCategoryIds')} className="sm:col-span-2">
              <ExtraCategories
                categories={categories}
                mainId={draft.categoryId}
                chosenIds={draft.extraCategoryIds}
                error={errors.extraCategoryIds}
                onChange={(extraCategoryIds) => {
                  onChange({ extraCategoryIds });
                }}
              />
            </div>
          </fieldset>
        </FormPageSection>

        <FormPageSection
          title="Hình ảnh"
          description="Cần ảnh thật của đồ lẻ trước khi đăng bán."
          className="p-4 sm:p-5"
        >
          <div id={partFieldId('picture')}>{pictures}</div>
        </FormPageSection>

        <FormPageSection
          title="Mô hình tương thích"
          description="Khách chỉ thấy mô hình đã xác nhận hoặc tương thích có điều kiện."
          className="p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3.5">
            <div id={partFieldId('models')}>
              <ModelPicker
                models={draft.models}
                partName={nameWithout(draft.name, pathNameOf(categories, Number(draft.categoryId)))}
                error={errors.models}
                onChange={(models) => {
                  onChange({ models });
                }}
              />
            </div>
            <TextAreaField
              id={partFieldId('compatibilityNote')}
              label="Ghi chú tương thích"
              rows={2}
              value={draft.compatibilityNote}
              error={errors.compatibilityNote}
              onValueChange={(compatibilityNote) => {
                onChange({ compatibilityNote });
              }}
            />
          </div>
        </FormPageSection>

        <FormPageSection title="Tình trạng" className="p-4 sm:p-5">
          <fieldset disabled={isSheetLocked} className="grid gap-3.5 sm:grid-cols-2">
            <SelectField
              id={partFieldId('conditionId')}
              label="Tình trạng"
              isRequired
              placeholder="Chọn tình trạng"
              isDisabled={isSheetLocked}
              options={conditionOptions(conditions, Number(draft.conditionId))}
              value={draft.conditionId}
              error={errors.conditionId}
              onValueChange={(conditionId) => {
                onChange({ conditionId });
              }}
            />
            {condition?.requiresDefect || hasDefect ? (
              <>
                <SelectField
                  id={partFieldId('defectSeverity')}
                  label="Mức độ lỗi"
                  emptyLabel="Không có lỗi"
                  isDisabled={isSheetLocked}
                  options={SEVERITY_OPTIONS}
                  value={draft.defectSeverity}
                  error={errors.defectSeverity}
                  onValueChange={(defectSeverity) => {
                    onChange({ defectSeverity });
                  }}
                />
                <TextField
                  id={partFieldId('defectPlace')}
                  label="Vị trí lỗi"
                  value={draft.defectPlace}
                  error={errors.defectPlace}
                  onValueChange={(defectPlace) => {
                    onChange({ defectPlace });
                  }}
                />
                <TextField
                  id={partFieldId('defectEffect')}
                  label="Ảnh hưởng của lỗi"
                  value={draft.defectEffect}
                  error={errors.defectEffect}
                  onValueChange={(defectEffect) => {
                    onChange({ defectEffect });
                  }}
                />
              </>
            ) : null}
          </fieldset>
        </FormPageSection>

        <FormPageSection title="Mô tả và kích thước" className="p-4 sm:p-5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <TextAreaField
              className="sm:col-span-2"
              id={partFieldId('description')}
              label="Mô tả"
              rows={4}
              value={draft.description}
              error={errors.description}
              onValueChange={(description) => {
                onChange({ description });
              }}
            />
            <TextField
              id={partFieldId('dimensions')}
              label="Kích thước"
              placeholder="12 x 3 x 1 cm"
              disabled={isSheetLocked}
              value={draft.dimensions}
              error={errors.dimensions}
              onValueChange={(dimensions) => {
                onChange({ dimensions });
              }}
            />
            <TextField
              id={partFieldId('joint')}
              label="Khớp nối"
              placeholder="Chốt 3 mm"
              disabled={isSheetLocked}
              value={draft.joint}
              error={errors.joint}
              onValueChange={(joint) => {
                onChange({ joint });
              }}
            />
          </div>
        </FormPageSection>

        <FormPageSection
          title="Kho và đóng gói"
          description="Khách không thấy nguồn hàng và vị trí. Cỡ hộp dùng để tính phí giao, nên sửa theo hộp thật; để trống cả bốn ô thì tính như hộp của một mô hình."
          className="p-4 sm:p-5"
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <SelectField
              id={partFieldId('source')}
              label="Nguồn hàng"
              isDisabled={isSheetLocked}
              options={SOURCE_OPTIONS}
              value={draft.source}
              error={errors.source}
              onValueChange={(source) => {
                onChange({ source: source || 'purchase' });
              }}
            />
            <TextField
              id={partFieldId('sourceNote')}
              label="Ghi chú nguồn hàng"
              disabled={isSheetLocked}
              value={draft.sourceNote}
              error={errors.sourceNote}
              onValueChange={(sourceNote) => {
                onChange({ sourceNote });
              }}
            />
            <TextField
              id={partFieldId('warehouseLocation')}
              label="Vị trí trong kho"
              placeholder="Kệ B2, hộp 4"
              disabled={!canMoveStock}
              maxLength={120}
              value={draft.warehouseLocation}
              error={errors.warehouseLocation}
              onValueChange={(warehouseLocation) => {
                onChange({ warehouseLocation });
              }}
            />
            {savedStatus === null && canMoveStock ? (
              <>
                <TextField
                  id={partFieldId('quantity')}
                  label="Số lượng đang có"
                  hint="Tạo một phiếu nhập kho. Để trống nếu chưa có hàng."
                  inputMode="numeric"
                  value={draft.quantity}
                  error={errors.quantity}
                  onValueChange={(quantity) => {
                    onChange({ quantity });
                  }}
                />
                <MoneyField
                  id={partFieldId('unitCostVnd')}
                  label="Giá vốn một món"
                  hint="Để trống nếu chưa rõ."
                  valueVnd={draft.unitCostVnd}
                  error={errors.unitCostVnd}
                  onValueVndChange={(unitCostVnd) => {
                    onChange({ unitCostVnd });
                  }}
                />
              </>
            ) : null}
            <fieldset disabled={isSheetLocked} className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
              <legend className="sr-only">Hộp khi giao</legend>
              {BOX_FIELDS.map(([key, label]) => (
                <TextField
                  key={key}
                  id={partFieldId(key)}
                  label={label}
                  inputMode="numeric"
                  value={draft[key]}
                  error={errors[key]}
                  onValueChange={(value) => {
                    onChange({ [key]: value });
                  }}
                />
              ))}
            </fieldset>
            <Checkbox
              id={partFieldId('isFragile')}
              label="Dễ gãy, không chồng hàng nặng lên"
              disabled={isSheetLocked}
              checked={draft.isFragile}
              onCheckedChange={(checked) => {
                onChange({ isFragile: checked === true });
              }}
            />
          </div>
        </FormPageSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-4">
        <FormPageSection
          title="Giá và hiển thị"
          description={isManager ? undefined : 'Quản trị viên đặt giá và đăng bán.'}
          className="p-4"
        >
          <div className="flex flex-col gap-3.5">
            <SelectField
              id={partFieldId('status')}
              label="Trạng thái"
              isDisabled={!isManager}
              hint="Hết hàng và còn hàng lại thì hệ thống tự đổi."
              options={statuses.map((value) => ({ value, label: STATUSES[value].label }))}
              value={draft.status}
              error={errors.status}
              onValueChange={(status) => {
                onChange({ status: status || 'draft' });
              }}
            />
            <MoneyField
              id={partFieldId('listPriceVnd')}
              label="Giá bán"
              isDisabled={!isManager}
              valueVnd={draft.listPriceVnd}
              error={errors.listPriceVnd}
              onValueVndChange={(listPriceVnd) => {
                onChange({ listPriceVnd });
              }}
            />
            {isManager ? (
              <>
                <MoneyField
                  id={partFieldId('salePriceVnd')}
                  label="Giá khuyến mãi"
                  hint="Để trống cả ba ô nếu không khuyến mãi."
                  valueVnd={draft.salePriceVnd}
                  error={errors.salePriceVnd}
                  onValueVndChange={(salePriceVnd) => {
                    onChange({ salePriceVnd });
                  }}
                />
                <DateTimeField
                  id={partFieldId('saleStartsAt')}
                  label="Bắt đầu khuyến mãi"
                  value={draft.saleStartsAt}
                  error={errors.saleStartsAt}
                  onValueChange={(saleStartsAt) => {
                    onChange({ saleStartsAt });
                  }}
                />
                <DateTimeField
                  id={partFieldId('saleEndsAt')}
                  label="Kết thúc khuyến mãi"
                  value={draft.saleEndsAt}
                  error={errors.saleEndsAt}
                  onValueChange={(saleEndsAt) => {
                    onChange({ saleEndsAt });
                  }}
                />
              </>
            ) : null}
            {figures}
          </div>
        </FormPageSection>
      </div>
    </div>
  );
};
