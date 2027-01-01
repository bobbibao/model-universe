/** Where a price or campaign comes from: typed in, a file, a collector or development data. */
export const PRICE_SOURCES = ['manual', 'csv', 'scraper', 'fixture'] as const;
export type PriceSource = (typeof PRICE_SOURCES)[number];

export const SOURCE_STATUSES = ['ok', 'degraded', 'blocked', 'off'] as const;
export type SourceStatus = (typeof SOURCE_STATUSES)[number];

export const MAX_PRICE_VND = 1_000_000_000;
export const MAX_TITLE_LENGTH = 200;
const DAY_MS = 86_400_000;

export interface IFieldError {
  readonly path: string;
  readonly message: string;
}

const hostOf = (url: string): string => new URL(url).hostname.replace(/^www\./, '');

/** A collector reads only the competitor's own shop, never a marketplace. */
const isOnWebsite = (url: string, website: string): boolean => hostOf(url) === hostOf(website);

interface IObservedPrice {
  /** `null` when nobody of that name or id is known. */
  readonly competitor: { readonly website: string | null } | null;
  readonly sku: string | null;
  readonly isKnownSku: boolean;
  readonly url: string | null;
  readonly observedAt: Date;
  readonly isWatched: boolean;
}

/** Everything wrong with a price somebody typed in or sent in a file; empty when it can be saved. */
export const priceErrors = (price: IObservedPrice, now: Date): IFieldError[] => {
  const { competitor, sku, isKnownSku, url, observedAt, isWatched } = price;
  const errors: IFieldError[] = [];
  if (!competitor) errors.push({ path: 'competitor', message: 'This competitor is unknown: add it first.' });
  if (sku !== null && !isKnownSku) errors.push({ path: 'sku', message: `We have no product ${sku}.` });
  if (sku === null && url === null)
    errors.push({ path: 'sku', message: 'Name our product or the page of the competitor.' });
  if (observedAt.getTime() > now.getTime() + DAY_MS)
    errors.push({ path: 'observedAt', message: 'This day is in the future.' });
  if (isWatched && competitor && !(url && competitor.website && isOnWebsite(url, competitor.website)))
    errors.push({ path: 'isWatched', message: "Only a page of the competitor's own website can be watched." });
  return errors;
};
