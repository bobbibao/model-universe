import type { operations } from '@mu/api-client';
import { instantOf, shopClock } from '../../../lib/dates/shop-clock';
import type { IPictures } from '../../products/utils/pictures';
import type { StockSource } from '../../stock/utils/stock-source';
import type { CompatibilityStatus, DefectSeverity, Part, PartCondition, PartStatus } from './part';

type AddPartRequest = operations['AdminPartsController_add_v1']['requestBody']['content']['application/json'];
type EditPartRequest = operations['AdminPartsController_edit_v1']['requestBody']['content']['application/json'];

export interface IDraftModel {
  readonly modelId: number;
  readonly code: string;
  readonly name: string;
  readonly status: CompatibilityStatus;
  readonly note: string;
}

/** The form of a part; an empty text is a field nobody filled in. */
export interface IPartDraft {
  readonly sku: string;
  readonly name: string;
  readonly status: PartStatus;
  readonly categoryId: string;
  readonly extraCategoryIds: readonly number[];
  readonly models: readonly IDraftModel[];
  readonly compatibilityNote: string;
  readonly conditionId: string;
  readonly defectPlace: string;
  readonly defectSeverity: DefectSeverity | '';
  readonly defectEffect: string;
  readonly source: StockSource;
  readonly sourceNote: string;
  readonly warehouseLocation: string;
  readonly dimensions: string;
  readonly joint: string;
  readonly lengthCm: string;
  readonly widthCm: string;
  readonly heightCm: string;
  readonly weightGram: string;
  readonly isFragile: boolean;
  readonly description: string;
  readonly listPriceVnd: number | null;
  readonly salePriceVnd: number | null;
  readonly saleStartsAt: string;
  readonly saleEndsAt: string;
  /** Only while the part is added. */
  readonly quantity: string;
  readonly unitCostVnd: number | null;
}
export type PartErrors = Partial<Record<keyof IPartDraft | 'picture', string>>;

export const EMPTY_PART: IPartDraft = {
  sku: '',
  name: '',
  status: 'draft',
  categoryId: '',
  extraCategoryIds: [],
  models: [],
  compatibilityNote: '',
  conditionId: '',
  defectPlace: '',
  defectSeverity: '',
  defectEffect: '',
  source: 'purchase',
  sourceNote: '',
  warehouseLocation: '',
  dimensions: '',
  joint: '',
  // A small box to start from: without one the parcel is that of a whole boxed model.
  lengthCm: '15',
  widthCm: '10',
  heightCm: '5',
  weightGram: '100',
  isFragile: true,
  description: '',
  listPriceVnd: null,
  salePriceVnd: null,
  saleStartsAt: '',
  saleEndsAt: '',
  quantity: '',
  unitCostVnd: null,
};

const textOf = (value: number | string | null | undefined): string => (value ?? '').toString();

export const draftOf = (part: Part): IPartDraft => ({
  sku: part.sku,
  name: part.name,
  status: part.status,
  categoryId: String(part.categoryId),
  extraCategoryIds: part.extraCategoryIds,
  models: part.compatibility.map((fit) => ({ ...fit, note: textOf(fit.note) })),
  compatibilityNote: textOf(part.compatibilityNote),
  conditionId: String(part.conditionId),
  defectPlace: textOf(part.defect?.place),
  defectSeverity: part.defect?.severity ?? '',
  defectEffect: textOf(part.defect?.effect),
  source: part.source,
  sourceNote: textOf(part.sourceNote),
  warehouseLocation: textOf(part.warehouseLocation),
  dimensions: textOf(part.dimensions),
  joint: textOf(part.joint),
  lengthCm: textOf(part.packaging?.lengthCm),
  widthCm: textOf(part.packaging?.widthCm),
  heightCm: textOf(part.packaging?.heightCm),
  weightGram: textOf(part.packaging?.weightGram),
  isFragile: part.packaging?.fragile ?? true,
  description: textOf(part.description),
  listPriceVnd: part.listPriceVnd || null,
  salePriceVnd: part.sale?.priceVnd ?? null,
  saleStartsAt: part.sale ? shopClock(part.sale.startsAt) : '',
  saleEndsAt: part.sale ? shopClock(part.sale.endsAt) : '',
  quantity: '',
  unitCostVnd: null,
});

export const picturesOfPart = ({ imageUrl, images }: Pick<Part, 'imageUrl' | 'images'>): IPictures => ({
  main: imageUrl ? { url: imageUrl } : null,
  gallery: images.map((url) => ({ url })),
});

const hasDefect = ({ defectPlace, defectSeverity, defectEffect }: IPartDraft): boolean =>
  Boolean(defectPlace.trim() || defectSeverity || defectEffect.trim());
const boxOf = ({ lengthCm, widthCm, heightCm, weightGram }: IPartDraft) => ({
  lengthCm: lengthCm.trim(),
  widthCm: widthCm.trim(),
  heightCm: heightCm.trim(),
  weightGram: weightGram.trim(),
});
const hasBox = (draft: IPartDraft): boolean => Object.values(boxOf(draft)).some((value) => value !== '');
const isSaleAsked = ({ salePriceVnd, saleStartsAt, saleEndsAt }: IPartDraft): boolean =>
  salePriceVnd !== null || saleStartsAt !== '' || saleEndsAt !== '';

const BOX_LIMITS = { lengthCm: 200, widthCm: 200, heightCm: 200, weightGram: 50_000 } as const;

/** What is typed and no moment yet stays a text of its own. */
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const saleErrors = (draft: IPartDraft): PartErrors => {
  if (!isSaleAsked(draft)) return {};
  const { salePriceVnd, listPriceVnd, saleStartsAt, saleEndsAt } = draft;
  const isTooHigh = salePriceVnd !== null && salePriceVnd >= (listPriceVnd ?? 0);
  return {
    ...(!salePriceVnd && { salePriceVnd: 'Nhập giá khuyến mãi.' }),
    ...(isTooHigh && { salePriceVnd: 'Giá khuyến mãi phải thấp hơn giá bán.' }),
    ...(!MOMENT.test(saleStartsAt) && { saleStartsAt: 'Chọn ngày bắt đầu.' }),
    ...(!MOMENT.test(saleEndsAt) && { saleEndsAt: 'Chọn ngày kết thúc.' }),
    ...(saleStartsAt && saleEndsAt && saleStartsAt >= saleEndsAt && { saleEndsAt: 'Phải sau ngày bắt đầu.' }),
  };
};

const boxErrors = (draft: IPartDraft): PartErrors => {
  if (!hasBox(draft)) return {};
  const wrong = Object.entries(boxOf(draft)).filter(([key, value]) => {
    const limit = BOX_LIMITS[key as keyof typeof BOX_LIMITS];
    return !/^\d{1,5}$/.test(value) || Number(value) < 1 || Number(value) > limit;
  });
  return Object.fromEntries(wrong.map(([key]) => [key, 'Nhập số nguyên hợp lệ, hoặc để trống cả bốn ô.']));
};

/** What stops a save; for a part on sale also what customers need. */
export const errorsOf = (draft: IPartDraft, { main }: IPictures, conditions: readonly PartCondition[]): PartErrors => {
  const condition = conditions.find(({ id }) => String(id) === draft.conditionId);
  const isDefectNeeded = hasDefect(draft) || (draft.status === 'selling' && condition?.requiresDefect === true);
  return {
    ...(!draft.name.trim() && { name: 'Nhập tên đồ lẻ.' }),
    ...(!draft.categoryId && { categoryId: 'Chọn danh mục chính.' }),
    ...(!draft.conditionId && { conditionId: 'Chọn tình trạng.' }),
    ...(draft.models.some(({ status, note }) => status === 'conditional' && !note.trim()) && {
      models: 'Ghi rõ điều kiện cho mô hình tương thích có điều kiện.',
    }),
    ...(isDefectNeeded && !draft.defectPlace.trim() && { defectPlace: 'Ghi vị trí lỗi.' }),
    ...(isDefectNeeded && !draft.defectSeverity && { defectSeverity: 'Chọn mức độ lỗi.' }),
    ...(isDefectNeeded && !draft.defectEffect.trim() && { defectEffect: 'Ghi lỗi ảnh hưởng thế nào.' }),
    ...(draft.status === 'selling' && !draft.listPriceVnd && { listPriceVnd: 'Nhập giá bán trước khi đăng.' }),
    ...(draft.status === 'selling' && !main && { picture: 'Cần ảnh thật trước khi đăng bán.' }),
    ...(draft.quantity.trim() &&
      !/^[1-9]\d{0,4}$/.test(draft.quantity.trim()) && { quantity: 'Nhập số nguyên từ 1 đến 99.999.' }),
    ...saleErrors(draft),
    ...boxErrors(draft),
  };
};

const sheetOf = (draft: IPartDraft, { main, gallery }: IPictures) => {
  const { lengthCm, widthCm, heightCm, weightGram } = boxOf(draft);
  const { defectSeverity } = draft;
  return {
    name: draft.name.trim(),
    status: draft.status,
    categoryId: Number(draft.categoryId),
    extraCategoryIds: draft.extraCategoryIds.filter((id) => String(id) !== draft.categoryId),
    compatibility: draft.models.map(({ modelId, status, note }) => ({ modelId, status, note: note.trim() || null })),
    compatibilityNote: draft.compatibilityNote.trim() || null,
    conditionId: Number(draft.conditionId),
    defect: defectSeverity
      ? { place: draft.defectPlace.trim(), severity: defectSeverity, effect: draft.defectEffect.trim() }
      : null,
    source: draft.source,
    sourceNote: draft.sourceNote.trim() || null,
    warehouseLocation: draft.warehouseLocation.trim() || null,
    dimensions: draft.dimensions.trim() || null,
    joint: draft.joint.trim() || null,
    packaging: hasBox(draft)
      ? {
          ...{ lengthCm: Number(lengthCm), widthCm: Number(widthCm), heightCm: Number(heightCm) },
          ...{ weightGram: Number(weightGram), fragile: draft.isFragile, orientation: 'any' as const },
        }
      : null,
    description: draft.description.trim() || null,
    imageUrl: main?.url ?? '',
    images: gallery.map(({ url }) => url),
    listPriceVnd: draft.listPriceVnd ?? 0,
    sale:
      draft.salePriceVnd === null
        ? null
        : {
            priceVnd: draft.salePriceVnd,
            startsAt: instantOf(draft.saleStartsAt),
            endsAt: instantOf(draft.saleEndsAt),
          },
  };
};

export const addRequestOf = (draft: IPartDraft, pictures: IPictures): AddPartRequest => {
  const [sku, quantity] = [draft.sku.trim(), Number(draft.quantity.trim())];
  return {
    ...sheetOf(draft, pictures),
    ...(sku && { sku }),
    stock: quantity > 0 ? { quantity, unitCostVnd: draft.unitCostVnd } : null,
  };
};

/** `packaging.orientation` and the seconds of a sale stay as they were: the form does not show them. */
export const editRequestOf = (part: Part, draft: IPartDraft, pictures: IPictures): EditPartRequest => {
  const sheet = sheetOf(draft, pictures);
  const { packaging, sale } = part;
  const isSaleSame =
    sale !== null &&
    draft.saleStartsAt === shopClock(sale.startsAt) &&
    draft.saleEndsAt === shopClock(sale.endsAt) &&
    draft.salePriceVnd === sale.priceVnd;
  return {
    ...sheet,
    ...(isSaleSame && { sale }),
    packaging:
      sheet.packaging && packaging ? { ...sheet.packaging, orientation: packaging.orientation } : sheet.packaging,
    sku: draft.sku.trim(),
    version: part.version,
  };
};
