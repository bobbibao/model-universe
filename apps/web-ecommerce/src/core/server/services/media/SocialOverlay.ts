import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import {
  OVERLAY_FONT,
  OVERLAY_LINE_HEIGHT,
  OVERLAY_MARGIN,
  OVERLAY_MAX_WIDTH,
  type OverlayPlacement,
} from '../../../../shared/social-overlay';

// Draws the posting text (shared/social-overlay.ts) on a stored shop photo: bold white with a dark outline, centred on
// its placement and kept inside the photo. Without a placement the text goes to the calmest of a few spots, judged on
// a small greyscale copy (edges and distance from the backdrop colour), the top centre preferred.
// Drawn photos are files under <upload root>/social, named by a hash of everything that shapes them, so a photo is
// drawn once and the platforms fetch it like any other upload.

const MAX_EDGE = 1600;
const RENDER_VERSION = 'v2';
const FOLDER = 'social';

export interface OverlayRequest {
  // The photo: an absolute file path (a stored upload), or its bytes.
  file: string | Buffer;
  lines: string[];
  // Font size as a share of the photo's width.
  fontShare: number;
  placement?: Pick<OverlayPlacement, 'x' | 'y' | 'scale' | 'angle'>;
}

const escapeXml = (text: string) =>
  text.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

// The text alone on a transparent layer, trimmed to its ink, so its size is exact.
async function textLayer(lines: string[], fontPx: number) {
  const longest = Math.max(...lines.map((line) => line.length));
  const width = Math.ceil(fontPx * (longest * 0.95 + 2));
  const height = Math.ceil(fontPx * (lines.length * OVERLAY_LINE_HEIGHT + 1.5));
  const stroke = Math.max(2, Math.round(fontPx * 0.13));
  const tspans = lines
    .map((line, i) => `<tspan x="${width / 2}" dy="${i ? fontPx * OVERLAY_LINE_HEIGHT : 0}">${escapeXml(line)}</tspan>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <text x="${width / 2}" y="${fontPx * 1.2}" text-anchor="middle" font-family="${OVERLAY_FONT.replace(/"/g, '')}"
    font-weight="900" font-size="${fontPx}" fill="#ffffff" stroke="#111111" stroke-width="${stroke}"
    stroke-linejoin="round" paint-order="stroke">${tspans}</text></svg>`;
  const { data, info } = await sharp(Buffer.from(svg))
    .png()
    .trim({ threshold: 1 })
    .toBuffer({ resolveWithObject: true });
  return { png: data, width: info.width, height: info.height };
}

// Where the text block (as shares of the photo) sits best: the lowest mean "busyness" under it, weighted so the top
// centre wins ties, then the bottom centre, then the corners.
export async function autoPlacement(photo: Buffer, boxWidth: number, boxHeight: number) {
  const N = 48;
  const { data } = await sharp(photo)
    .greyscale()
    .resize(N, N, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => data[y * N + x];
  const border: number[] = [];
  for (let i = 0; i < N; i++) border.push(at(i, 0), at(i, N - 1), at(0, i), at(N - 1, i));
  border.sort((a, b) => a - b);
  const backdrop = border[border.length >> 1];
  const busy = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = at(x, y);
      const dx = Math.abs(at(Math.min(N - 1, x + 1), y) - at(Math.max(0, x - 1), y));
      const dy = Math.abs(at(x, Math.min(N - 1, y + 1)) - at(x, Math.max(0, y - 1)));
      busy[y * N + x] = dx + dy + 0.6 * Math.abs(v - backdrop);
    }
  const w = Math.min(1, boxWidth),
    h = Math.min(1, boxHeight);
  const left = OVERLAY_MARGIN + w / 2,
    right = 1 - OVERLAY_MARGIN - w / 2;
  const top = OVERLAY_MARGIN + h / 2,
    bottom = 1 - OVERLAY_MARGIN - h / 2;
  const spots = [
    { x: 0.5, y: top, weight: 1 },
    { x: 0.5, y: bottom, weight: 1.12 },
    { x: left, y: top, weight: 1.08 },
    { x: right, y: top, weight: 1.08 },
    { x: left, y: bottom, weight: 1.18 },
    { x: right, y: bottom, weight: 1.18 },
    { x: 0.5, y: 0.3, weight: 1.35 },
    { x: 0.5, y: 0.7, weight: 1.4 },
  ];
  let best = spots[0],
    bestScore = Infinity;
  for (const spot of spots) {
    const x0 = Math.max(0, Math.floor((spot.x - w / 2) * N)),
      x1 = Math.min(N, Math.ceil((spot.x + w / 2) * N));
    const y0 = Math.max(0, Math.floor((spot.y - h / 2) * N)),
      y1 = Math.min(N, Math.ceil((spot.y + h / 2) * N));
    let sum = 0,
      count = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        sum += busy[y * N + x];
        count++;
      }
    const score = (count ? sum / count : Infinity) * spot.weight;
    if (score < bestScore) {
      bestScore = score;
      best = spot;
    }
  }
  return { x: Math.round(best.x * 10000) / 10000, y: Math.round(best.y * 10000) / 10000 };
}

// The photo, upright and at most MAX_EDGE on its longer side, with the text's layer sized to fit it.
async function prepare({ file, lines, fontShare: baseShare, placement }: OverlayRequest) {
  const fontShare = baseShare * (placement?.scale ?? 1);
  const angle = placement?.angle ?? 0;
  // A path is read into memory first: sharp given a path keeps the file open (Windows then refuses to replace it).
  const photo = await sharp(typeof file === 'string' ? await fs.promises.readFile(file) : file)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .toBuffer();
  const meta = await sharp(photo).metadata();
  const width = meta.width ?? 0,
    height = meta.height ?? 0;
  if (!width || !height) throw new Error('unreadable image');
  // The text, turned when asked; a block wider or taller than the photo allows is drawn smaller as a whole.
  const draw = async (px: number) => {
    const flat = await textLayer(lines, px);
    if (!angle) return flat;
    const { data, info } = await sharp(flat.png)
      .rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { png: data, width: info.width, height: info.height };
  };
  let layer = await draw(Math.max(10, Math.round(width * fontShare)));
  const widest = width * (angle ? 0.96 : OVERLAY_MAX_WIDTH);
  const tallest = height * (angle ? 0.96 : 0.6);
  const shrink = Math.min(widest / layer.width, tallest / layer.height);
  if (shrink < 1) layer = await draw(Math.max(8, Math.floor(width * fontShare * shrink)));
  return { photo, width, height, layer };
}

// The suggested placement for this text on this photo.
export async function suggestPlacement(request: OverlayRequest) {
  const { photo, width, height, layer } = await prepare(request);
  return autoPlacement(photo, layer.width / width, layer.height / height);
}

// The photo with the text drawn on it, as a JPEG.
export async function drawOverlay(request: OverlayRequest): Promise<Buffer> {
  const { photo, width, height, layer } = await prepare(request);
  const place = request.placement ?? (await autoPlacement(photo, layer.width / width, layer.height / height));
  const margin = Math.round(Math.min(width, height) * OVERLAY_MARGIN);
  const clamp = (value: number, low: number, high: number) => Math.round(Math.min(Math.max(value, low), high));
  const left = clamp(place.x * width - layer.width / 2, margin, Math.max(margin, width - layer.width - margin));
  const top = clamp(place.y * height - layer.height / 2, margin, Math.max(margin, height - layer.height - margin));
  return sharp(photo)
    .composite([{ input: layer.png, left: Math.max(0, left), top: Math.max(0, top) }])
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

// The drawn photo as a stored upload (drawn once per distinct input): its public path under /uploads/social.
export async function storedOverlay(request: OverlayRequest & { file: string }, uploadRoot: string): Promise<string> {
  const stat = fs.statSync(request.file);
  const key = crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        RENDER_VERSION,
        request.file,
        stat.size,
        stat.mtimeMs,
        request.lines,
        request.fontShare,
        request.placement ?? null,
      ]),
    )
    .digest('hex')
    .slice(0, 32);
  const name = `${key}.jpg`;
  const target = path.join(uploadRoot, FOLDER, name);
  if (!fs.existsSync(target)) {
    const drawn = await drawOverlay(request);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temporary = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, drawn);
    fs.renameSync(temporary, target);
  }
  return `/uploads/${FOLDER}/${name}`;
}
