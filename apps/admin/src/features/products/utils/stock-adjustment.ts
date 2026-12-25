import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type AdjustmentRequest = operations['StockController_adjust_v1']['requestBody']['content']['application/json'];
type AdjustmentResult = operations['StockController_adjust_v1']['responses'][200]['content']['application/json'];
export type StockAdjustment =
  operations['StockController_listAdjustments_v1']['responses'][200]['content']['application/json'][number];
export type AdjustmentReason = AdjustmentRequest['reason'];

export const ADJUSTMENT_REASON_LABELS: Readonly<Record<AdjustmentReason, string>> = {
  count: 'Kiểm kê thực tế',
  damaged: 'Hàng hỏng, lỗi',
  lost: 'Mất, thất lạc',
  found: 'Tìm thấy hàng',
  display_or_gift: 'Trưng bày, tặng, dùng mẫu',
  entry_error: 'Sửa số nhập sai trước đó',
  other: 'Lý do khác',
};

export const adjustStock = async (
  request: AdjustmentRequest,
  header: { readonly 'idempotency-key': string },
): Promise<AdjustmentResult> =>
  bodyOf(await shopApi.POST('/api/v1/admin/stock-adjustments', { body: request, params: { header } }));

export const loadAdjustments = async (productId: number): Promise<readonly StockAdjustment[]> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/products/{productId}/stock-adjustments', { params: { path: { productId } } }),
  );
