import { ApiProblem } from '../../../lib/api/api-problem';
import type { IPictures } from '../../products/utils/pictures';
import type { IPartDraft, PartErrors } from './part-draft';

export type PartField = keyof PartErrors;

/** What the page calls each field, in the order of the page. */
const LABELS = {
  name: 'Tên đồ lẻ',
  categoryId: 'Danh mục chính',
  sku: 'SKU',
  extraCategoryIds: 'Danh mục khác',
  picture: 'Ảnh chính',
  models: 'Mô hình tương thích',
  compatibilityNote: 'Ghi chú tương thích',
  conditionId: 'Tình trạng',
  defectSeverity: 'Mức độ lỗi',
  defectPlace: 'Vị trí lỗi',
  defectEffect: 'Ảnh hưởng của lỗi',
  description: 'Mô tả',
  dimensions: 'Kích thước',
  joint: 'Khớp nối',
  source: 'Nguồn hàng',
  sourceNote: 'Ghi chú nguồn hàng',
  warehouseLocation: 'Vị trí trong kho',
  quantity: 'Số lượng đang có',
  unitCostVnd: 'Giá vốn một món',
  lengthCm: 'Dài (cm)',
  widthCm: 'Rộng (cm)',
  heightCm: 'Cao (cm)',
  weightGram: 'Nặng (g)',
  isFragile: 'Dễ gãy',
  status: 'Trạng thái',
  listPriceVnd: 'Giá bán',
  salePriceVnd: 'Giá khuyến mãi',
  saleStartsAt: 'Bắt đầu khuyến mãi',
  saleEndsAt: 'Kết thúc khuyến mãi',
} as const satisfies Readonly<Record<PartField, string>>;
const FIELDS = Object.keys(LABELS) as PartField[];

/** Where the page shows the field. */
export const partFieldId = (field: PartField): string => `part-${field}`;

interface IPartProblem {
  readonly field: PartField;
  readonly label: string;
  readonly message: string;
}

const isEmpty = (field: PartField, draft: IPartDraft, { main }: IPictures): boolean => {
  if (field === 'picture') return main === null;
  const value = draft[field];
  return value === null || (typeof value === 'string' && value.trim() === '');
};

/** The errors of the form as a person reads them: what is missing, and what is there but wrong. */
export const problemsOf = (errors: PartErrors, draft: IPartDraft, pictures: IPictures) => {
  const problems = FIELDS.flatMap((field): IPartProblem[] => {
    const message = errors[field];
    return message === undefined ? [] : [{ field, label: LABELS[field], message }];
  });
  return {
    missing: problems.filter(({ field }) => isEmpty(field, draft, pictures)),
    wrong: problems.filter(({ field }) => !isEmpty(field, draft, pictures)),
  };
};

/** Names of the api that are not those of the form. */
const FIELD_OF_PATH: readonly (readonly [RegExp, PartField])[] = [
  [/^(imageUrl|images)\b/, 'picture'],
  [/^compatibility\b/, 'models'],
  [/^defect\.place$/, 'defectPlace'],
  [/^defect\.severity$/, 'defectSeverity'],
  [/^defect\b/, 'defectEffect'],
  [/^packaging\.(?=fragile|orientation)/, 'isFragile'],
  [/^sale\.startsAt$/, 'saleStartsAt'],
  [/^sale\.endsAt$/, 'saleEndsAt'],
  [/^sale\b/, 'salePriceVnd'],
  [/^stock\.unitCostVnd$/, 'unitCostVnd'],
  [/^stock\b/, 'quantity'],
];
const FIELD_OF_REASON: Readonly<Partial<Record<string, PartField>>> = {
  CATEGORY_UNKNOWN: 'categoryId',
  FILE_SIZE: 'picture',
  FILE_TYPE: 'picture',
  INVALID_IMAGE_CONTENT: 'picture',
  MODEL_UNKNOWN: 'models',
  PART_CATEGORY_TWICE: 'extraCategoryIds',
  PART_CONDITION_UNKNOWN: 'conditionId',
  PART_CONDITION_UNSAID: 'models',
  PART_DEFECT_REQUIRED: 'defectPlace',
  PART_MODEL_TWICE: 'models',
  PART_NOT_DRAFT: 'status',
  PART_PHOTO_REQUIRED: 'picture',
  PART_PRICE_REQUIRED: 'listPriceVnd',
  PART_STOCK_RESERVED: 'quantity',
  SALE_PERIOD: 'saleEndsAt',
  SALE_PRICE_TOO_HIGH: 'salePriceVnd',
  SALE_PRICE_TOO_LOW: 'salePriceVnd',
  SKU_FIXED: 'sku',
  SKU_TAKEN: 'sku',
};

const fieldOfPath = (path: string): PartField | undefined => {
  const known = FIELD_OF_PATH.find(([pattern]) => pattern.test(path))?.[1];
  // `packaging.lengthCm` is called the same in the form.
  const name = path.replace(/^packaging\./, '');
  return known ?? FIELDS.find((field) => field === name);
};

/** The fields that a refusal of the api is about; empty when it is about none of them. */
export const refusedFieldsOf = (error: unknown): PartErrors => {
  if (!(error instanceof ApiProblem)) return {};
  const byReason = FIELD_OF_REASON[error.reason ?? ''];
  if (byReason) return { [byReason]: error.message };
  return Object.fromEntries(
    error.paths.flatMap((path) => {
      const field = fieldOfPath(path);
      return field ? [[field, 'Máy chủ không nhận giá trị này. Hãy sửa lại hoặc để trống.']] : [];
    }),
  );
};
