import { describe, expect, it, vi } from 'vitest';
import {
  createAreaLists,
  findAreas,
  keepHouseNumber,
  modeOf,
  toDelivery,
  type IAreaLists,
} from '@/features/delivery/utils/areas';
import { fakeVisitorApi } from './visitor-api';

const LISTS: IAreaLists = {
  provinces: (mode) =>
    Promise.resolve(
      mode === 'new'
        ? [{ code: 'P29', name: 'Thành phố Hồ Chí Minh' }]
        : [{ code: '79', name: 'Thành phố Hồ Chí Minh' }],
    ),
  districts: () => Promise.resolve([{ code: '760', name: 'Quận 1' }]),
  wards: (mode) =>
    Promise.resolve(
      mode === 'new' ? [{ code: 'P29C0101', name: 'Phường Sài Gòn' }] : [{ code: '26734', name: 'Phường Bến Nghé' }],
    ),
};

describe('the areas of an address', () => {
  it('finds what a map names, however it writes it', async () => {
    const names = { province: 'TP. Hồ Chí Minh', district: 'quan 1', ward: 'Bến Nghé' };
    expect(await findAreas(LISTS, 'old', names)).toEqual({
      provinceCode: '79',
      provinceName: 'Thành phố Hồ Chí Minh',
      districtCode: '760',
      districtName: 'Quận 1',
      communeCode: '26734',
      communeName: 'Phường Bến Nghé',
    });
  });

  it('leaves open what the carriers do not know', async () => {
    const names = { province: 'Hồ Chí Minh', district: null, ward: 'Phường Không Có' };
    expect(await findAreas(LISTS, 'new', names)).toEqual({
      provinceCode: 'P29',
      provinceName: 'Thành phố Hồ Chí Minh',
    });
    expect(await findAreas(LISTS, 'new', { ...names, province: 'Tỉnh Không Có' })).toEqual({});
  });

  it('takes an address with every area, and the district only where there is one', () => {
    const two = { provinceCode: 'P29', communeCode: 'P29C0101', street: '1 Đường Thử' };
    expect(toDelivery(two)).toMatchObject({ districtCode: '', latitude: null });
    expect(toDelivery({ ...two, street: '1 ' })).toBeNull();
    expect(toDelivery({ ...two, communeCode: undefined })).toBeNull();
    const three = { provinceCode: '79', communeCode: '26734', street: '1 Đường Thử' };
    expect(toDelivery(three)).toBeNull();
    expect(toDelivery({ ...three, districtCode: '760' })).toMatchObject({ districtCode: '760' });
  });

  it('opens an address in the areas it was written in', () => {
    expect(modeOf({})).toBe('new');
    expect(modeOf({ communeCode: 'P29C0101' })).toBe('new');
    expect(modeOf({ communeCode: '26734' })).toBe('old');
    expect(modeOf({ districtName: 'Quận 1' })).toBe('old');
  });

  it.each([
    ['12 Trần Phú', '122 Trần Phú', '12 Trần Phú'],
    ['12/3 Trần', '5 Trần Phú', '12/3 Trần Phú'],
    ['Trần Phú', '122 Trần Phú', '122 Trần Phú'],
    ['12 Trần', 'Trần Phú', 'Trần Phú'],
  ])('%s with the suggestion %s becomes %s', (typed, suggested, expected) => {
    expect(keepHouseNumber(typed, suggested)).toBe(expected);
  });

  it('asks for a list once, and again after a failure', async () => {
    let isFirst = true;
    const api = fakeVisitorApi({
      'GET /api/v1/shipping/provinces': () => {
        if (!isFirst) return { body: [{ code: 'P01', name: 'Hà Nội' }] };
        isFirst = false;
        return { status: 503, body: { error: 'No.', code: 'unavailable' } };
      },
    });
    const lists = createAreaLists();
    await expect(lists.provinces('new')).rejects.toThrow('No.');
    await lists.provinces('new');
    expect(await lists.provinces('new')).toEqual([{ code: 'P01', name: 'Hà Nội' }]);
    expect(api.callsOf('GET /api/v1/shipping/provinces')).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
