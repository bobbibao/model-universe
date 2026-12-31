import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type Answer<TOperation extends keyof operations> = operations[TOperation]['responses'] extends {
  200: { content: { 'application/json': infer TBody } };
}
  ? TBody
  : never;

export type Product = Answer<'AdminProductController_get_v1'>;
type ProductPage = Answer<'ProductShelfController_list_v1'>;
export type ProductRow = ProductPage['items'][number];
export type InventoryStatus = Product['inventoryStatus'];

export type ModelKind = NonNullable<Product['modelKind']>;

export const MODEL_KIND_OPTIONS: readonly { readonly value: ModelKind; readonly label: string }[] = [
  { value: 'metal_build', label: 'Metal Build (lắp sẵn)' },
  { value: 'kit', label: 'Kit lắp ráp' },
];

export const INVENTORY_STATUS_LABELS: Readonly<Record<InventoryStatus, string>> = {
  available: 'Sẵn sàng bán',
  quarantine: 'Cách ly kiểm tra',
  donation_pending: 'Chờ quyên góp',
  recycle: 'Chờ tái chế',
};
const INVENTORY_STATUSES: readonly InventoryStatus[] = ['available', 'quarantine', 'donation_pending', 'recycle'];
export const INVENTORY_STATUS_OPTIONS = INVENTORY_STATUSES.map((value) => ({
  value,
  label: INVENTORY_STATUS_LABELS[value],
}));

export const productPath = (id: number): string => `/products/${id}`;

export const loadProduct = async (productId: number): Promise<Product> =>
  bodyOf(await shopApi.GET('/api/v1/admin/products/{productId}', { params: { path: { productId } } }));
