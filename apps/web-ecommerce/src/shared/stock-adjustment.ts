// Why an admin corrects a product's stock without a receipt or an order (StockAdjustmentService).
export const STOCK_ADJUSTMENT_REASONS = [
  'count',
  'damaged',
  'lost',
  'found',
  'display_or_gift',
  'entry_error',
  'other',
] as const;
export type StockAdjustmentReason = (typeof STOCK_ADJUSTMENT_REASONS)[number];

// Shop staff read these in Vietnamese (AGENT_LANGUAGE: text for people is Vietnamese).
export const STOCK_ADJUSTMENT_LABELS: Record<StockAdjustmentReason, string> = {
  count: 'Kiểm kê thực tế',
  damaged: 'Hàng hỏng, lỗi',
  lost: 'Mất, thất lạc',
  found: 'Tìm thấy hàng',
  display_or_gift: 'Trưng bày, tặng, dùng mẫu',
  entry_error: 'Sửa số nhập sai trước đó',
  other: 'Lý do khác',
};
