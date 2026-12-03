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
  });
});
