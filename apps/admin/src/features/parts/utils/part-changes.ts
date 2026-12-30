import { formatVnd } from '@mu/ui';
import { type PartCategory, type PartCondition, type PartHistory, type PartStatus, pathNameOf, STATUSES } from './part';

const FIELDS: Readonly<Record<string, string>> = {
  sku: 'SKU',
  name: 'Tên',
  status: 'Trạng thái',
  categoryId: 'Danh mục chính',
  extraCategoryIds: 'Danh mục khác',
  compatibility: 'Mô hình tương thích',
  compatibilityNote: 'Ghi chú tương thích',
  conditionId: 'Tình trạng',
  defect: 'Lỗi',
  source: 'Nguồn hàng',
  sourceNote: 'Ghi chú nguồn hàng',
  warehouseLocation: 'Vị trí trong kho',
  dimensions: 'Kích thước',
  joint: 'Khớp nối',
  packaging: 'Đóng gói',
  description: 'Mô tả',
  imageUrl: 'Ảnh chính',
  images: 'Ảnh phụ',
  listPriceVnd: 'Giá bán',
  sale: 'Khuyến mãi',
};

/** What somebody changed, in a line for each field; long texts and lists only say that they changed. */
export const changeTexts = (
  changes: PartHistory['changes'],
  categories: readonly PartCategory[],
  conditions: readonly PartCondition[],
): string[] => {
  const nameOf = (id: unknown): string => pathNameOf(categories, Number(id)) || `#${String(id)}`;
  const read: Readonly<Record<string, (value: unknown) => string>> = {
    sku: String,
    name: String,
    status: (status) => STATUSES[status as PartStatus].label,
    categoryId: nameOf,
    extraCategoryIds: (ids) => (ids as readonly number[]).map(nameOf).join(', ') || 'không có',
    conditionId: (id) => conditions.find((condition) => condition.id === id)?.name ?? `#${String(id)}`,
    warehouseLocation: (location) => (location === null ? 'chưa có' : String(location)),
    listPriceVnd: (price) => formatVnd(Number(price)),
    sale: (sale) => (sale === null ? 'không có' : formatVnd((sale as { readonly priceVnd: number }).priceVnd)),
  };
  return Object.entries(changes).map(([field, { from, to }]) => {
    const [label, textOf] = [FIELDS[field] ?? field, read[field]];
    return textOf ? `${label}: ${textOf(from)} → ${textOf(to)}` : `${label}: đã sửa`;
  });
};
