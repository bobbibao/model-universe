import type { operations } from '@mu/api-client';

export type RecommendationReport =
  operations['AdminRecommendationsController_readReport_v1']['responses'][200]['content']['application/json'];
export type RecommendationSettings =
  operations['AdminRecommendationsController_getSettings_v1']['responses'][200]['content']['application/json'];

type Strategy = RecommendationReport['byStrategy'][number]['strategy'];
type Surface = RecommendationReport['bySurface'][number]['surface'];

export const STRATEGY_LABELS: Readonly<Record<Strategy, string>> = {
  for_you: 'Dành riêng cho khách',
  similar: 'Sản phẩm tương tự',
  related: 'Sản phẩm liên quan',
  bought_together: 'Thường mua cùng nhau',
  trending: 'Xu hướng nổi bật',
  budget_alternative: 'Lựa chọn hợp ngân sách',
  cart_addon: 'Mua kèm trong giỏ',
};
export const SURFACE_LABELS: Readonly<Record<Surface, string>> = {
  home: 'Trang chủ',
  product_detail: 'Chi tiết sản phẩm',
  cart: 'Giỏ hàng và thanh toán',
  catalog: 'Danh mục và tìm kiếm',
  wishlist: 'Danh sách yêu thích',
};

export const percentText = (percent: number): string => `${percent.toLocaleString('vi-VN')}%`;
