import {
  deliveryDayRange,
  isDeliveryAddressComplete,
  isTwoLevelAddress,
  superAiReceiverArea,
} from '@/shared/fulfillment';

describe('two-level addresses (since 1 July 2025)', () => {
  const twoLevel = {
    provinceCode: 'P29',
    provinceName: 'Thành phố Hồ Chí Minh',
    districtCode: '',
    districtName: '',
    communeCode: 'P29C0002',
    communeName: 'Phường An Hội Đông',
    street: '965 Quang Trung',
  };
  const threeLevel = {
    provinceCode: '79',
    provinceName: 'Thành phố Hồ Chí Minh',
    districtCode: '764',
    districtName: 'Quận Gò Vấp',
    communeCode: '26878',
    communeName: 'Phường 14',
    street: '965 Quang Trung',
  };

  it('tells the two systems apart by the SuperAI commune code', () => {
    expect(isTwoLevelAddress(twoLevel)).toBe(true);
    expect(isTwoLevelAddress(threeLevel)).toBe(false);
    expect(isTwoLevelAddress(null)).toBe(false);
  });

  it('sends the ward as the receiver district for a two-level address', () => {
    expect(superAiReceiverArea(twoLevel)).toEqual({ newAddress: true, district: 'Phường An Hội Đông' });
    expect(superAiReceiverArea(threeLevel)).toEqual({ newAddress: false, district: 'Quận Gò Vấp' });
  });

  it('needs a district only for a three-level address', () => {
    expect(isDeliveryAddressComplete(twoLevel)).toBe(true);
    expect(isDeliveryAddressComplete(threeLevel)).toBe(true);
    expect(isDeliveryAddressComplete({ ...threeLevel, districtCode: '' })).toBe(false);
    expect(isDeliveryAddressComplete({ ...twoLevel, communeCode: '' })).toBe(false);
    expect(isDeliveryAddressComplete({ ...twoLevel, street: '12' })).toBe(false);
  });

  it('turns a carrier estimate into whole days', () => {
    expect(deliveryDayRange('Khoảng 0.6 - 1.1 ngày')).toEqual({ min: 1, max: 2 });
    expect(deliveryDayRange('Khoảng 2,1 - 2,6 ngày')).toEqual({ min: 3, max: 3 });
    expect(deliveryDayRange('')).toBeNull();
  });
});
