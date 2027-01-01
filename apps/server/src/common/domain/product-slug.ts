import { slugify } from '@mu/domain';

const MAX_LENGTH = 90;
const UNNAMED = 'mo-hinh';

/** The last part of a product page's address, exactly as the first shop builds it: search engines know those pages. */
export const productSlug = (name: string): string => slugify(name).slice(0, MAX_LENGTH).replace(/-$/, '') || UNNAMED;
