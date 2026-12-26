import type { operations } from '@mu/api-client';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

export type SaveSupplierBody = operations['SupplierController_create_v1']['requestBody']['content']['application/json'];
type RequestKey = Readonly<{ 'idempotency-key': string }>;

const PATH = '/api/v1/admin/suppliers/{supplierId}';

export const createSupplier = async (body: SaveSupplierBody, headers: RequestKey) =>
  bodyOf(await shopApi.POST('/api/v1/admin/suppliers', { body, params: { header: headers } }));

export const updateSupplier = async (supplierId: number, body: SaveSupplierBody) =>
  bodyOf(await shopApi.PUT(PATH, { params: { path: { supplierId } }, body }));

export const removeSupplier = async (supplierId: number): Promise<void> => {
  assertDone(await shopApi.DELETE(PATH, { params: { path: { supplierId } } }));
};
