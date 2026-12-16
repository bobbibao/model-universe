import { toVietnamese } from '../../src/shared/server/utils/MessagesVi';

describe('Vietnamese error messages', () => {
  it('translates fixed and valued messages, and leaves unknown ones as they are', () => {
    expect(toVietnamese('The verified amount must equal the remaining COD balance.')).toBe(
      'Số tiền xác minh phải bằng đúng tiền COD còn phải thu.',
    );
    expect(toVietnamese('The verified transfer must be between 270000 and 2732000 VND.')).toBe(
      'Số tiền đã xác minh phải từ 270000 đến 2732000 VND.',
    );
    expect(toVietnamese('Không tìm thấy đơn hàng.')).toBe('Không tìm thấy đơn hàng.');
    expect(toVietnamese('Some new message.')).toBe('Some new message.');
    // Field names inside a valued message are translated too.
    expect(toVietnamese('Provide the outer length (cm), from 1 to 210.')).toBe('Nhập chiều dài ngoài (cm), từ 1 đến 210.');
    expect(toVietnamese('Provide Carrier 5 maximum weight (g), from 500 to 100000.')).toBe(
      'Nhập khối lượng tối đa (g) của hãng 5, từ 500 đến 100000.',
    );
  });
});
