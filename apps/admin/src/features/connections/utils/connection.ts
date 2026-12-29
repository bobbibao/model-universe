import type { operations } from '@mu/api-client';

export type ConnectionsView =
  operations['AdminConnectionController_list_v1']['responses'][200]['content']['application/json'];
export type Connection = ConnectionsView['connections'][number];
export type ConnectionRequest =
  operations['AdminConnectionRequestController_get_v1']['responses'][200]['content']['application/json'];
export type Scope = Connection['scopes'][number];

export const PERSONAL_SCOPE: Scope = 'customers:read';

/** What an admin allows, in the words of the consent page. */
export const SCOPE_LABELS: Readonly<Record<Scope, string>> = {
  'products:read': 'Xem sản phẩm, tồn kho, giá bán và giá nhập',
  'products:write': 'Sửa sản phẩm, đề xuất giá và tồn kho',
  'orders:read': 'Xem đơn hàng, giao hàng và trả hàng',
  'money:read': 'Xem thu chi, hoàn tiền và báo cáo',
  'trade:read': 'Xem thu mua, cầm cố, giữ hàng và đối tác',
  'promotion:read': 'Xem khuyến mãi, quảng cáo và thị trường',
  'ai:read': 'Xem khu vực AI',
  'shop:read': 'Xem tài khoản, liên hệ, thông báo, chính sách và nhật ký',
  'customers:read': 'Xem dữ liệu cá nhân của khách và đối tác',
};

const SHORT_LABELS: Readonly<Record<Scope, string>> = {
  'products:read': 'sản phẩm',
  'products:write': 'sửa sản phẩm',
  'orders:read': 'đơn hàng',
  'money:read': 'thu chi',
  'trade:read': 'thu mua, cầm cố',
  'promotion:read': 'khuyến mãi',
  'ai:read': 'AI',
  'shop:read': 'tài khoản, nhật ký',
  'customers:read': 'dữ liệu cá nhân',
};

/** For the list of the connections: "Xem sản phẩm, đơn hàng; sửa sản phẩm". */
export const scopesText = (scopes: readonly Scope[]): string => {
  const reading = scopes.filter((scope) => scope !== 'products:write').map((scope) => SHORT_LABELS[scope]);
  const text = [
    ...(reading.length > 0 ? [`xem ${reading.join(', ')}`] : []),
    ...(scopes.includes('products:write') ? [SHORT_LABELS['products:write']] : []),
  ].join('; ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};
