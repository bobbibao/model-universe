const COMBINING_DIACRITICS_PATTERN = /[\u0300-\u036f]/g;
const VIETNAMESE_D_PATTERN = /đ/g;

/** Words as people type them in a hurry: without capitals and Vietnamese signs. */
export const normalizeSearchText = (value: string): string =>
  value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(VIETNAMESE_D_PATTERN, 'd')
    .replace(COMBINING_DIACRITICS_PATTERN, '')
    .trim();
