import sharp from 'sharp';
import type { IPoint } from '../../domain/posts/photo-text.js';

export const PHOTO_MARGIN = 0.03;

/** The photo is judged on a grey copy of this many pixels a side. */
const SIDE = 48;

/** How much happens at each pixel: edges, and the distance from the colour around the model. */
const busynessOf = (grey: Buffer): Float32Array => {
  const at = (x: number, y: number) => grey[y * SIDE + x] ?? 0;
  const last = SIDE - 1;
  const border = Array.from({ length: SIDE }, (_, i) => [at(i, 0), at(i, last), at(0, i), at(last, i)]).flat();
  const backdrop = border.sort((a, b) => a - b)[border.length >> 1] ?? 0;
  return Float32Array.from({ length: SIDE * SIDE }, (_, index) => {
    const x = index % SIDE;
    const y = Math.floor(index / SIDE);
    const across = Math.abs(at(Math.min(last, x + 1), y) - at(Math.max(0, x - 1), y));
    const down = Math.abs(at(x, Math.min(last, y + 1)) - at(x, Math.max(0, y - 1)));
    return across + down + 0.6 * Math.abs(at(x, y) - backdrop);
  });
};

const rounded = (value: number): number => Math.round(value * 10_000) / 10_000;

/** The calmest of a few places for a box of this size (in shares of the photo); of equal ones the top centre. */
export const findCalmPlace = async (
  photo: Buffer,
  box: { readonly width: number; readonly height: number },
): Promise<IPoint> => {
  const busy = busynessOf(await sharp(photo).greyscale().resize(SIDE, SIDE, { fit: 'fill' }).raw().toBuffer());
  const halfWidth = Math.min(1, box.width) / 2;
  const halfHeight = Math.min(1, box.height) / 2;
  const left = PHOTO_MARGIN + halfWidth;
  const top = PHOTO_MARGIN + halfHeight;
  // The higher the weight, the calmer a place has to be to win.
  const places = [
    { x: 0.5, y: top, weight: 1 },
    { x: 0.5, y: 1 - top, weight: 1.12 },
    { x: left, y: top, weight: 1.08 },
    { x: 1 - left, y: top, weight: 1.08 },
    { x: left, y: 1 - top, weight: 1.18 },
    { x: 1 - left, y: 1 - top, weight: 1.18 },
    { x: 0.5, y: 0.3, weight: 1.35 },
    { x: 0.5, y: 0.7, weight: 1.4 },
  ];
  const scoreOf = ({ x, y, weight }: (typeof places)[number]): number => {
    const toX = Math.min(SIDE, Math.ceil((x + halfWidth) * SIDE));
    const toY = Math.min(SIDE, Math.ceil((y + halfHeight) * SIDE));
    let sum = 0;
    let count = 0;
    for (let row = Math.max(0, Math.floor((y - halfHeight) * SIDE)); row < toY; row++)
      for (let column = Math.max(0, Math.floor((x - halfWidth) * SIDE)); column < toX; column++) {
        sum += busy[row * SIDE + column] ?? 0;
        count++;
      }
    return count === 0 ? Infinity : (sum / count) * weight;
  };
  const best = places.reduce((calmest, place) => (scoreOf(place) < scoreOf(calmest) ? place : calmest));
  return { x: rounded(best.x), y: rounded(best.y) };
};
