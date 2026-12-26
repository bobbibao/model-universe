/** Written in the text; the price of the product takes its place when the photo is drawn. */
const PRICE_TOKEN = '{gia}';
export const PHOTO_TEXT_SIZES = ['s', 'm', 'l'] as const;
type PhotoTextSize = (typeof PHOTO_TEXT_SIZES)[number];
export const MAX_LINES = 4;
export const MAX_TEXT_LENGTH = 120;
export const MAX_PLACEMENTS = 40;
export const MIN_SCALE = 0.4;
export const MAX_SCALE = 3;

/** Shares of the width and the height of a photo, from 0 to 1. */
export interface IPoint {
  readonly x: number;
  readonly y: number;
}

/** Where the middle of the text is on one photo. */
export interface IPlacement extends IPoint {
  readonly photoUrl: string;
  /** Against the size of the text on the other photos. */
  readonly scale: number;
  /** Clockwise, in degrees from -179 to 180. */
  readonly angle: number;
}

/** The price or the note a photo of a product carries in posts and ads. */
export interface IPhotoText {
  readonly isEnabled: boolean;
  readonly text: string;
  readonly size: PhotoTextSize;
  /** A photo without one gets its text where it hides least. */
  readonly placements: readonly IPlacement[];
}

/** Until an admin writes another one. */
export const defaultPhotoText = (isNew: boolean): IPhotoText => ({
  isEnabled: true,
  text: `${isNew ? 'new' : '2hand'} ${PRICE_TOKEN}`,
  size: 'm',
  placements: [],
});

const grouped = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** As the shop writes prices on photos: 550k, 1.250k, 666.667đ. */
export const shortPrice = (priceVnd: number): string => {
  if (priceVnd <= 0) return '';
  return priceVnd % 1000 === 0 ? `${grouped(priceVnd / 1000)}k` : `${grouped(priceVnd)}đ`;
};

export const linesOf = (text: string, priceVnd: number): string[] =>
  text
    .replaceAll(PRICE_TOKEN, shortPrice(priceVnd))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, MAX_LINES);

const rounded = (value: number, digits: number): number => Number(value.toFixed(digits));
const within = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

const turnOf = (degrees: number): number => {
  const turn = ((Math.round(degrees) % 360) + 360) % 360;
  return turn > 180 ? turn - 360 : turn;
};

/** Keeps every text inside its photo; the first placement of a photo counts. */
export const tidyPlacements = (placements: readonly IPlacement[]): IPlacement[] => {
  const byPhoto = new Map<string, IPlacement>();
  for (const { photoUrl, x, y, scale, angle } of placements)
    if (!byPhoto.has(photoUrl))
      byPhoto.set(photoUrl, {
        photoUrl,
        x: rounded(within(x, 0, 1), 4),
        y: rounded(within(y, 0, 1), 4),
        scale: rounded(within(scale, MIN_SCALE, MAX_SCALE), 2),
        angle: turnOf(angle),
      });
  return [...byPhoto.values()];
};
