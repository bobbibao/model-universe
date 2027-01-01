import { describe, expect, it } from 'vitest';
import { findByText } from '../../src/lib/search-match';

const PAGES = [
  'Đơn hàng',
  'Khách hàng',
  'Giữ hàng',
  'Nhập kho',
  'Mã ưu đãi',
  'Miễn phí vận chuyển',
  'Vòng quay may mắn',
  'Hộp phê duyệt',
  'Trợ lý khách hàng',
];
const find = (query: string) => findByText(PAGES, query, (page) => [page]);

describe('finding by text', () => {
  it('shows everything until somebody types', () => {
    expect(find('')).toEqual(PAGES);
    expect(find('  ')).toEqual(PAGES);
  });

  it.each([
    ['don hang', ['Đơn hàng']],
    ['ĐƠN HÀNG', ['Đơn hàng']],
    ['donhang', ['Đơn hàng']],
    ['dh', ['Đơn hàng']],
    ['dhang', ['Đơn hàng']],
    ['gh', ['Giữ hàng']],
    ['kh', ['Khách hàng', 'Nhập kho', 'Trợ lý khách hàng']],
    ['mpvc', ['Miễn phí vận chuyển']],
    ['vqmm', ['Vòng quay may mắn']],
    ['vong mm', ['Vòng quay may mắn']],
  ])('understands the short form %s', (query, pages) => {
    expect(find(query)).toEqual(pages);
  });

  it.each([
    ['đơn hnag', ['Đơn hàng']],
    ['ddon hang', ['Đơn hàng']],
    ['donhnag', ['Đơn hàng']],
    ['nhaapj kho', ['Nhập kho']],
    ['phe duyeet', ['Hộp phê duyệt']],
    ['van chuyne', ['Miễn phí vận chuyển']],
    ['vogn quay', ['Vòng quay may mắn']],
  ])('forgives the slip in %s', (query, pages) => {
    expect(find(query)).toEqual(pages);
  });

  it('finds nothing for other words, and keeps slips out while something fits without them', () => {
    expect(find('báo cáo thuế')).toEqual([]);
    expect(find('x')).toEqual([]);
    expect(findByText(['Kho', 'Khu'], 'kho', (page) => [page])).toEqual(['Kho']);
  });
});
