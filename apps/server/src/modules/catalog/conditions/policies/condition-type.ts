/** A condition a unit can be sold in, with the rules its product has to follow. */
export interface IConditionType {
  readonly key: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly descriptionVi: string | null;
  readonly descriptionEn: string | null;
  /** Ends the SKU of a product in this condition. */
  readonly skuSuffix: string;
  readonly sortOrder: number;
  /** `false`: products keep it, but no new one gets it. */
  readonly isActive: boolean;
  /** Buy-backs, partner listings and the catalogue rely on it. */
  readonly isSystem: boolean;
  /** Every unit is one of a kind, with photos of its own. */
  readonly uniqueUnit: boolean;
  readonly requiresMissingAccessories: boolean;
  readonly requiresDefects: boolean;
}

const builtIn = (
  type: Pick<
    IConditionType,
    'descriptionEn' | 'descriptionVi' | 'key' | 'nameEn' | 'nameVi' | 'skuSuffix' | 'sortOrder'
  > &
    Partial<IConditionType>,
): IConditionType => ({
  isActive: true,
  isSystem: true,
  uniqueUnit: false,
  requiresMissingAccessories: false,
  requiresDefects: false,
  ...type,
});

export const BUILT_IN_TYPES: readonly IConditionType[] = [
  builtIn({
    key: 'new',
    nameVi: 'Mới',
    nameEn: 'New',
    descriptionVi: 'Hàng mới nguyên hộp.',
    descriptionEn: 'New in its box.',
    skuSuffix: 'N',
    sortOrder: 10,
  }),
  builtIn({
    key: 'preowned',
    nameVi: '2hand',
    nameEn: 'Pre-owned',
    descriptionVi: 'Hàng đã qua sử dụng, mỗi sản phẩm là một chiếc riêng có ảnh thật.',
    descriptionEn: 'Second hand: each one is a single unit with photos of the actual item.',
    skuSuffix: '2H',
    sortOrder: 20,
    uniqueUnit: true,
  }),
  builtIn({
    key: 'incomplete',
    nameVi: 'Thiếu phụ kiện',
    nameEn: 'Missing accessories',
    descriptionVi: 'Còn đủ mô hình nhưng thiếu các phụ kiện được liệt kê.',
    descriptionEn: 'The model is complete but the listed accessories are missing.',
    skuSuffix: 'TPK',
    sortOrder: 30,
    requiresMissingAccessories: true,
  }),
  builtIn({
    key: 'defective',
    nameVi: 'Có lỗi',
    nameEn: 'Defective',
    descriptionVi: 'Có lỗi riêng được công bố bên dưới; giá đã tính theo lỗi.',
    descriptionEn: 'Has the individual defects listed below; the price reflects them.',
    skuSuffix: 'LOI',
    sortOrder: 40,
    requiresDefects: true,
  }),
];
