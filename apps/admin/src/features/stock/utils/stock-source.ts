import type { StockImport } from './stock-import';

export type StockSource = NonNullable<StockImport['source']>;

/** Where goods are from when no supplier sold them to the shop. */
export const STOCK_SOURCES: Readonly<Record<StockSource, string>> = {
  purchase: 'Nhập riêng',
  whole_kit: 'Tháo từ mô hình nguyên bộ',
  broken_kit: 'Tháo từ mô hình lỗi',
  customer: 'Khách thanh lý',
  consignment: 'Ký gửi',
  printed: 'In 3D',
  other: 'Nguồn khác',
};

export const originOf = ({ supplier, source }: Pick<StockImport, 'supplier' | 'source'>): string =>
  supplier?.name ?? (source ? STOCK_SOURCES[source] : 'Không rõ');
