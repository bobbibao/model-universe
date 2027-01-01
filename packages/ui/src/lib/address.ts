// Vietnamese administrative names compared without accents and without their unit prefix ("Thành phố", "Tỉnh",
// "Quận", "Phường"...), so "q1", "quan 1" and "Quận 1" or "ha noi" and "Thành phố Hà Nội" match reliably.
const DIACRITICS_PATTERN = /[\u0300-\u036f]/g;
const AREA_PREFIX_PATTERN =
  /^(?:(?:thanh pho|tinh|quan|huyen|thi xa|phuong|xa|thi tran|dac khu)\s+|(?:tp|q|h|tx|p|x|tt)\.\s*|[qp](?=\d))/;

export const normalizeAreaName = (value: string): string =>
  value.normalize('NFD').replace(DIACRITICS_PATTERN, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

export const stripAreaPrefix = (value: string): string =>
  normalizeAreaName(value)
    .replace(AREA_PREFIX_PATTERN, '')
    .replace(/^0+(?=\d)/, '');

export const ADDRESS_MODES = ['new', 'old'] as const;
export type AddressMode = (typeof ADDRESS_MODES)[number];

export interface IAddressUnit {
  readonly code: string;
  readonly name: string;
}

export interface IAddressDraft {
  readonly provinceCode?: string | undefined;
  readonly provinceName?: string | undefined;
  readonly districtCode?: string | undefined;
  readonly districtName?: string | undefined;
  readonly communeCode?: string | undefined;
  readonly communeName?: string | undefined;
  readonly street?: string | undefined;
  readonly latitude?: number | null | undefined;
  readonly longitude?: number | null | undefined;
}
