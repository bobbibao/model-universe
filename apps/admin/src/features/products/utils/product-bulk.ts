import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { ApiProblem, RefusedTogether } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import type { ProductRow } from './product';

type BulkRequest = operations['AdminProductController_editInBulk_v1']['requestBody']['content']['application/json'];
export type BulkChanges = BulkRequest['changes'];

/** The same change to all of them, or to none: the refusal then names the products it is about. */
export const editInBulk = async (
  products: readonly ProductRow[],
  changes: BulkChanges,
  headersFor: (request: unknown) => { readonly 'idempotency-key': string },
) => {
  const request: BulkRequest = {
    items: products.map(({ id, updatedAt }) => ({ productId: id, expectedUpdatedAt: updatedAt })),
    changes,
  };
  try {
    return bodyOf(
      await shopApi.POST('/api/v1/admin/products/bulk', { body: request, params: { header: headersFor(request) } }),
    );
  } catch (error) {
    if (!(error instanceof ApiProblem) || error.reason !== 'BULK_PRODUCT_BLOCKED') throw error;
    throw new RefusedTogether('Chưa cập nhật sản phẩm nào vì:', 'sản phẩm', error, (index) => {
      const product = products[index];
      return product && `#${product.id} ${product.name}`;
    });
  }
};
