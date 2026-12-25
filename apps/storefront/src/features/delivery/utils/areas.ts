import { stripAreaPrefix, type AddressMode, type IAddressDraft, type IAddressUnit } from '@mu/ui';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

export type Place = NonNullable<AnswerOf<'/api/v1/shipping/place'>['place']>;
type AreaNames = Pick<Place, 'province' | 'district' | 'ward'>;
type Areas = Pick<
  IAddressDraft,
  'provinceCode' | 'provinceName' | 'districtCode' | 'districtName' | 'communeCode' | 'communeName'
>;

/** Takes every area out of an address. */
export const CLEAR_AREAS = {
  provinceCode: undefined,
  provinceName: undefined,
  districtCode: undefined,
  districtName: undefined,
  communeCode: undefined,
  communeName: undefined,
} as const satisfies Areas;

const STREET_MIN = 4;
/** `P29C0120`: an area of since July 2025, which has no district. */
const TWO_LEVEL_WARD = /^P\d+C\d+$/i;

/** The areas since July 2025 have two levels, those before had three. */
export const levelOf = (mode: AddressMode): '2' | '3' => (mode === 'new' ? '2' : '3');

export const modeOf = ({ communeCode, districtName }: IAddressDraft): AddressMode => {
  if (communeCode) return TWO_LEVEL_WARD.test(communeCode) ? 'new' : 'old';
  return districtName ? 'old' : 'new';
};

export interface IAreaLists {
  readonly provinces: (mode: AddressMode) => Promise<readonly IAddressUnit[]>;
  readonly districts: (provinceCode: string) => Promise<readonly IAddressUnit[]>;
  /** Of a province with two levels, or of a district. */
  readonly wards: (mode: AddressMode, parentCode: string) => Promise<readonly IAddressUnit[]>;
}

/** The areas the carriers know. Each list is asked for once; one that failed is asked for again. */
export const createAreaLists = (): IAreaLists => {
  const lists = new Map<string, Promise<readonly IAddressUnit[]>>();
  const once = (key: string, load: () => Promise<readonly IAddressUnit[]>): Promise<readonly IAddressUnit[]> => {
    const known = lists.get(key);
    if (known) return known;
    const list = load();
    list.catch(() => lists.delete(key));
    lists.set(key, list);
    return list;
  };

  return {
    provinces: (mode) =>
      once(`provinces ${mode}`, () =>
        answerOf(visitorApi().GET('/api/v1/shipping/provinces', { params: { query: { level: levelOf(mode) } } })),
      ),
    districts: (province) =>
      once(`districts ${province}`, () =>
        answerOf(visitorApi().GET('/api/v1/shipping/districts', { params: { query: { province } } })),
      ),
    wards: (mode, parent) =>
      once(`wards ${mode} ${parent}`, () =>
        answerOf(
          visitorApi().GET('/api/v1/shipping/communes', {
            params: { query: mode === 'new' ? { province: parent } : { district: parent } },
          }),
        ),
      ),
  };
};

const unitNamed = (units: readonly IAddressUnit[], name: string | null): IAddressUnit | undefined =>
  name === null ? undefined : units.find((unit) => stripAreaPrefix(unit.name) === stripAreaPrefix(name));

/** Finds the areas a map or an older address names. What the carriers do not know stays open for the customer. */
export const findAreas = async (
  lists: IAreaLists,
  mode: AddressMode,
  { province: provinceName, district: districtName, ward: wardName }: AreaNames,
): Promise<Areas> => {
  const province = unitNamed(await lists.provinces(mode), provinceName);
  if (!province) return {};
  const ofProvince = { provinceCode: province.code, provinceName: province.name };

  const district = mode === 'old' ? unitNamed(await lists.districts(province.code), districtName) : undefined;
  if (mode === 'old' && !district) return ofProvince;
  const ofDistrict = district ? { districtCode: district.code, districtName: district.name } : {};

  const ward = unitNamed(await lists.wards(mode, (district ?? province).code), wardName);
  const ofWard = ward ? { communeCode: ward.code, communeName: ward.name } : {};
  return { ...ofProvince, ...ofDistrict, ...ofWard };
};

/** An address a carrier can deliver to, as the server takes it; `null` while something is missing. */
export const toDelivery = (draft: IAddressDraft) => {
  const {
    provinceCode,
    provinceName = '',
    districtCode = '',
    districtName = '',
    communeCode,
    communeName = '',
  } = draft;
  const street = draft.street?.trim() ?? '';
  const hasDistrict = districtCode !== '' || TWO_LEVEL_WARD.test(communeCode ?? '');
  if (!provinceCode || !communeCode || !hasDistrict || street.length < STREET_MIN) return null;
  return {
    provinceCode,
    provinceName,
    districtCode,
    districtName,
    communeCode,
    communeName,
    street,
    latitude: draft.latitude ?? null,
    longitude: draft.longitude ?? null,
  };
};

const HOUSE_NUMBER = /^\s*(\d[\w/-]*)(?=\s)/;

/** A map rarely knows every house: the number the customer typed wins over the one of the suggestion. */
export const keepHouseNumber = (typed: string, suggested: string): string => {
  const typedNumber = HOUSE_NUMBER.exec(typed)?.[1];
  const suggestedNumber = HOUSE_NUMBER.exec(suggested)?.[1];
  return typedNumber && suggestedNumber ? suggested.replace(suggestedNumber, typedNumber) : suggested;
};
