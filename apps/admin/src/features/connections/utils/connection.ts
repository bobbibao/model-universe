import type { operations } from '@mu/api-client';

export type ConnectionsView =
  operations['AdminConnectionController_list_v1']['responses'][200]['content']['application/json'];
export type Connection = ConnectionsView['connections'][number];
export type ConnectionRequest =
  operations['AdminConnectionRequestController_get_v1']['responses'][200]['content']['application/json'];
export type Scope = Connection['scopes'][number];

export const scopesText = (scopes: readonly Scope[]): string =>
  scopes.includes('products:write') ? 'Xem và sửa sản phẩm' : 'Chỉ xem';
