import { describe, expect, it } from 'vitest';
import { splitAddress, streetLine } from '#modules/sales/shipping/infrastructure/geocoding/address-line.js';

describe('Openmap address parts', () => {
  it('splits street, ward, district and province (three-level names)', () => {
    expect(splitAddress('Vincom, 72 Lê Thánh Tôn, phường Bến Nghé, quận 1, thành phố Hồ Chí Minh'.split(','))).toEqual({
      street: '72 Lê Thánh Tôn',
      ward: 'phường Bến Nghé',
      district: 'quận 1',
      province: 'thành phố Hồ Chí Minh',
    });
    expect(splitAddress('12 Đường 3, xã Bình Hưng, huyện Bình Chánh, thành phố Hồ Chí Minh'.split(','))).toMatchObject({
      ward: 'xã Bình Hưng',
      district: 'huyện Bình Chánh',
    });
    expect(splitAddress('Hồ Xuân Hương, phường 9, thành phố Đà Lạt, tỉnh Lâm Đồng'.split(','))).toMatchObject({
      district: 'thành phố Đà Lạt',
      province: 'tỉnh Lâm Đồng',
    });
    // A line without a province is not guessed into areas.
    expect(splitAddress('UBND Phường Quy Nhơn, 32, Nguyễn Huệ'.split(','))).toMatchObject({
      province: null,
      ward: null,
    });
  });

  it('keeps only the street of a geocoded line', () => {
    expect(streetLine('Lẩu Băng Chuyền, 12 Nguyễn Huệ')).toBe('12 Nguyễn Huệ');
    expect(streetLine('The Park Residence, Block B, 12 Nguyễn Hữu Thọ')).toBe('Block B, 12 Nguyễn Hữu Thọ');
    expect(streetLine('17 Phố Trần Nguyên Hãn, French Quarter')).toBe('17 Phố Trần Nguyên Hãn');
    expect(streetLine('Historic Building at Ho Chi Minh statue, Lê Thánh Tôn')).toBe('Lê Thánh Tôn');
    expect(streetLine('Hẻm 12 Lê Văn Sỹ')).toBe('Hẻm 12 Lê Văn Sỹ');
    expect(streetLine('Đại Học Bách Khoa - 268 Lý Thường Kiệt')).toBe('268 Lý Thường Kiệt');
    expect(streetLine('Số 12 LK 06B C17')).toBe('Số 12 LK 06B C17');
  });
});
