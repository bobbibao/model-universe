const MAX_LENGTH = 90;
const UNNAMED = 'mo-hinh';

/** The last part of a product page's address, exactly as today's shop builds it: search engines know those pages. */
export const productSlug = (name: string): string =>
  name
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .replaceAll(/đ/gi, 'd')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, MAX_LENGTH)
    .replaceAll(/-+$/g, '') || UNNAMED;
