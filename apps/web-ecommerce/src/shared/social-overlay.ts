// The text the shop writes on a product's photos when they go out on Facebook (a post, or the image of an ad): a price
// or a short note ("new 550k", "full box 600k") in bold white with a dark outline. It is stored on the product
// (socialOverlay) and drawn by the server (media/SocialOverlay.ts) when a post is published; the admin edits it on
// the product page and drags it off the model, per photo. A photo without a saved place gets one chosen from the
// photo itself (the calmest of a few spots, the top centre first).

export type OverlaySize = 's' | 'm' | 'l';
export const OVERLAY_SIZES: OverlaySize[] = ['s', 'm', 'l'];
// Font size as a share of the photo's width.
export const OVERLAY_FONT_SHARE: Record<OverlaySize, number> = { s: 0.07, m: 0.09, l: 0.12 };
// The widest a line may be (a share of the photo's width); a longer line makes the whole text smaller.
export const OVERLAY_MAX_WIDTH = 0.92;
export const OVERLAY_MARGIN = 0.03;
export const OVERLAY_LINE_HEIGHT = 1.15;
export const OVERLAY_MAX_LINES = 4;
export const OVERLAY_MAX_CHARS = 120;
export const OVERLAY_MAX_PLACEMENTS = 40;
// Written in the text, replaced by the product's current price when the photo is drawn.
export const OVERLAY_PRICE_TOKEN = '{gia}';
export const OVERLAY_FONT = "'Segoe UI Black', 'Arial Black', 'Segoe UI', Arial, sans-serif";

// Where the text's centre sits on one photo, as shares of its width and height (0..1), how much larger or smaller it
// is drawn there than the product's size (`scale`, OVERLAY_MIN_SCALE..OVERLAY_MAX_SCALE, 1 when absent) and how far
// it is turned (`angle`, degrees clockwise, -180..180, 0 when absent).
export interface OverlayPlacement {
  src: string;
  x: number;
  y: number;
  scale?: number;
  angle?: number;
}
export const OVERLAY_MIN_SCALE = 0.4;
export const OVERLAY_MAX_SCALE = 3;
export interface SocialOverlay {
  enabled: boolean;
  text: string;
  size: OverlaySize;
  // A list, not a map keyed by URL: API responses have their keys camel-cased.
  positions: OverlayPlacement[];
}

export const defaultOverlay = (isNew: boolean): SocialOverlay => ({
  enabled: true,
  text: `${isNew ? 'new' : '2hand'} ${OVERLAY_PRICE_TOKEN}`,
  size: 'm',
  positions: [],
});

const groupThousands = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// A whole VND price as the shop writes it on photos: 550000 -> "550k", 1250000 -> "1.250k", 666667 -> "666.667đ".
export function shortPrice(vnd: number): string {
  if (!Number.isSafeInteger(vnd) || vnd <= 0) return '';
  return vnd % 1000 === 0 ? `${groupThousands(vnd / 1000)}k` : `${groupThousands(vnd)}đ`;
}

// The lines drawn on the photo: the price token filled in, blank lines dropped, at most OVERLAY_MAX_LINES.
export function overlayLines(text: string, priceVnd: number): string[] {
  return text
    .split(OVERLAY_PRICE_TOKEN)
    .join(shortPrice(priceVnd))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, OVERLAY_MAX_LINES);
}

export const placementFor = (overlay: SocialOverlay, src: string) =>
  overlay.positions.find((placement) => placement.src === src);

const clampShare = (value: number) => Math.min(1, Math.max(0, Math.round(value * 10000) / 10000));

// A stored or submitted overlay, checked; null when it is not one.
export function readOverlay(raw: unknown): SocialOverlay | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.text !== 'string' || typeof value.enabled !== 'boolean') return null;
  const text = value.text.replace(/\r\n?/g, '\n');
  if (text.length > OVERLAY_MAX_CHARS || text.split('\n').length > OVERLAY_MAX_LINES) return null;
  const size = OVERLAY_SIZES.includes(value.size as OverlaySize) ? (value.size as OverlaySize) : 'm';
  const positions: OverlayPlacement[] = [];
  for (const item of Array.isArray(value.positions) ? value.positions.slice(0, OVERLAY_MAX_PLACEMENTS) : []) {
    const { src, x, y } = (item ?? {}) as Record<string, unknown>;
    if (typeof src !== 'string' || !src || src.length > 500) continue;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (positions.some((placement) => placement.src === src)) continue;
    const { scale, angle } = (item ?? {}) as Record<string, unknown>;
    const placement: OverlayPlacement = { src, x: clampShare(x), y: clampShare(y) };
    if (typeof scale === 'number' && Number.isFinite(scale) && scale !== 1)
      placement.scale = Math.round(Math.min(OVERLAY_MAX_SCALE, Math.max(OVERLAY_MIN_SCALE, scale)) * 100) / 100;
    if (typeof angle === 'number' && Number.isFinite(angle) && Math.round(angle) % 360 !== 0)
      placement.angle = ((((Math.round(angle) % 360) + 540) % 360) - 180) || 180;
    positions.push(placement);
  }
  return { enabled: value.enabled, text, size, positions };
}
