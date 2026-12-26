import type { IDeliveryAddress } from '@mu/domain';
import { expect, it } from 'vitest';
import type { ICarrierGateway } from '#modules/sales/shipping/application/shipments/ports/carrier-gateway.interface.js';
import { AddressChecker } from '#modules/sales/shipping/application/quotes/services/address.checker.js';

const carriers = {
  isEnabled: true,
  listProvinces: (levels: 2 | 3) =>
    Promise.resolve(levels === 2 ? [{ code: 'P29', name: 'Hà Nội' }] : [{ code: '1', name: 'Thành phố Hà Nội' }]),
  listDistricts: () => Promise.resolve([{ code: '2', name: 'Quận Ba Đình' }]),
  listCommunes: (parent: object) =>
    Promise.resolve(
      'provinceCode' in parent
        ? [{ code: 'P29C0120', name: 'Phường Ba Đình' }]
        : [{ code: '3', name: 'Phường Kim Mã' }],
    ),
};
const checker = (isEnabled = true) => new AddressChecker({ ...carriers, isEnabled } as unknown as ICarrierGateway);
const typed: IDeliveryAddress = {
  provinceCode: '1',
  provinceName: 'typed',
  districtCode: '2',
  districtName: 'typed',
  communeCode: '3',
  communeName: 'typed',
  street: '12 Kim Mã',
  latitude: null,
  longitude: null,
};

it('takes the names from the carrier, not from the page', async () => {
  expect(await checker().confirm(typed)).toMatchObject({
    provinceName: 'Thành phố Hà Nội',
    districtName: 'Quận Ba Đình',
    communeName: 'Phường Kim Mã',
  });
});

it('knows the areas with two levels, which have no district', async () => {
  expect(await checker().confirm({ ...typed, provinceCode: 'P29', communeCode: 'P29C0120' })).toMatchObject({
    provinceName: 'Hà Nội',
    districtCode: '',
    districtName: '',
    communeName: 'Phường Ba Đình',
  });
});

it('refuses a ward of another district', async () => {
  await expect(checker().confirm({ ...typed, communeCode: '4' })).rejects.toMatchObject({ reason: 'ADDRESS_INVALID' });
});

it('without a carrier takes a complete address as typed', async () => {
  expect(await checker(false).confirm(typed)).toEqual(typed);
  await expect(checker(false).confirm({ ...typed, districtName: '' })).rejects.toMatchObject({
    reason: 'ADDRESS_INCOMPLETE',
  });
});
