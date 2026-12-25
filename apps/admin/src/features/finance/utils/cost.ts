import type { operations } from '@mu/api-client';

export type CostType =
  operations['AdminCostTypesController_list_v1']['responses'][200]['content']['application/json'][number];
export type CostCategory = CostType['category'];
export type CostBasis = CostType['basis'];

export const CATEGORY_LABELS: Readonly<Record<CostCategory, string>> = {
  PACKAGING: 'Vật tư đóng gói',
  SHIPPING: 'Vận chuyển',
  LABOUR: 'Nhân công',
  OPERATING: 'Vận hành',
  OTHER: 'Chi phí khác',
};
export const BASIS_LABELS: Readonly<Record<CostBasis, string>> = {
  ORDER: 'Theo đơn',
  PARCEL: 'Theo kiện',
  QUANTITY: 'Theo lượng vật tư',
  ACTUAL: 'Chi phí thực tế',
};
