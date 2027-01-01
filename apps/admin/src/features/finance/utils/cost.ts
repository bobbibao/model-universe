import type { operations } from '@mu/api-client';

type Expense =
  operations['AdminExpensesController_list_v1']['responses'][200]['content']['application/json']['items'][number];
export type CostType =
  operations['AdminCostTypesController_list_v1']['responses'][200]['content']['application/json'][number];
export type CostCategory = CostType['category'];
export type CostBasis = CostType['basis'];

export const CATEGORY_LABELS: Readonly<Record<CostCategory, string>> = {
  PACKAGING: 'Vật tư đóng gói',
  SHIPPING: 'Vận chuyển',
  LABOUR: 'Nhân công',
  OPERATING: 'Vận hành',
  MARKETING: 'Marketing, quảng cáo',
  TECHNOLOGY: 'Website, phần mềm',
  OTHER: 'Chi phí khác',
  PURCHASE: 'Nhập hàng',
  EQUIPMENT: 'Thiết bị, đầu tư',
};
/** Money that became goods or equipment: it left the shop and lowers no profit when it is paid. */
export const isAsset = (category: CostCategory): boolean => category === 'PURCHASE' || category === 'EQUIPMENT';

export type CostGroup = Expense['group'];
export const GROUP_LABELS: Readonly<Record<CostGroup, string>> = {
  PURCHASE: 'Nhập hàng',
  OPERATING: 'Vận hành',
  INVESTMENT_OTHER: 'Đầu tư và khác',
};
export type PaymentMethod = NonNullable<Expense['paymentMethod']>;
export const PAYMENT_LABELS: Readonly<Record<PaymentMethod, string>> = {
  BANK_TRANSFER: 'Chuyển khoản',
  CASH: 'Tiền mặt',
  E_WALLET: 'Ví điện tử',
  OTHER: 'Cách khác',
};
export const optionsOf = <TValue extends string>(labels: Readonly<Record<TValue, string>>) =>
  (Object.keys(labels) as TValue[]).map((value) => ({ value, label: labels[value] }));
export const BASIS_LABELS: Readonly<Record<CostBasis, string>> = {
  ORDER: 'Theo đơn',
  PARCEL: 'Theo kiện',
  QUANTITY: 'Theo lượng vật tư',
  ACTUAL: 'Chi phí thực tế',
};
