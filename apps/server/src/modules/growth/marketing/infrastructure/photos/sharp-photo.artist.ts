import { createRequire } from 'node:module';
import { type Font, openSync } from 'fontkit';
import sharp from 'sharp';
import type { IPhotoArtist, IPhotoDrawing } from '../../application/media/ports/photo-artist.interface.js';
import type { IPoint } from '../../domain/media/photo-text.js';
import { findCalmPlace, PHOTO_MARGIN } from './calm-place.js';

// Drawn as outlines of the font in the package, so that a server without fonts writes the same letters.
const FONT_FILE = createRequire(import.meta.url).resolve(
  '@expo-google-fonts/be-vietnam-pro/900Black/BeVietnamPro_900Black.ttf',
);
const MAX_EDGE = 1600;
const LINE_HEIGHT = 1.15;
const STROKE_SHARE = 0.13;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

interface ILayer {
  readonly png: Buffer;
  readonly width: number;
  readonly height: number;
}
interface IPrepared {
  readonly photo: Buffer;
  readonly width: number;
  readonly height: number;
  readonly layer: ILayer;
}

export class SharpPhotoArtist implements IPhotoArtist {
  private font: Font | undefined;

  async draw(drawing: IPhotoDrawing): Promise<Uint8Array> {
    const prepared = await this.prepare(drawing);
    const { photo, width, height, layer } = prepared;
    const { x, y } = drawing.placement ?? (await this.placeOf(prepared));
    const margin = Math.round(Math.min(width, height) * PHOTO_MARGIN);
    const startOf = (share: number, whole: number, part: number) =>
      Math.max(0, Math.round(Math.max(margin, Math.min(share * whole - part / 2, whole - part - margin))));
    return sharp(photo)
      .composite([{ input: layer.png, left: startOf(x, width, layer.width), top: startOf(y, height, layer.height) }])
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
  }

  async findPlace(drawing: IPhotoDrawing): Promise<IPoint> {
    return this.placeOf(await this.prepare(drawing));
  }

  private placeOf({ photo, width, height, layer }: IPrepared): Promise<IPoint> {
    return findCalmPlace(photo, { width: layer.width / width, height: layer.height / height });
  }

  /** The photo upright, and its text in the largest size that fits. */
  private async prepare({ photo: source, lines, fontShare, placement }: IPhotoDrawing): Promise<IPrepared> {
    const { data: photo, info } = await sharp(source)
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    const angle = placement?.angle ?? 0;
    const fontPx = width * fontShare * (placement?.scale ?? 1);
    const layer = await this.write(lines, Math.max(10, Math.round(fontPx)), angle);
    const shrink = Math.min(
      (width * (angle ? 0.96 : 0.92)) / layer.width,
      (height * (angle ? 0.96 : 0.6)) / layer.height,
    );
    if (shrink >= 1) return { photo, width, height, layer };
    return { photo, width, height, layer: await this.write(lines, Math.max(8, Math.floor(fontPx * shrink)), angle) };
  }

  /** Bold white letters with a dark edge on nothing, cut to their size. */
  private async write(lines: readonly string[], fontPx: number, angle: number): Promise<ILayer> {
    const font = (this.font ??= openSync(FONT_FILE) as Font);
    const scale = fontPx / font.unitsPerEm;
    const stroke = Math.max(2, Math.round(fontPx * STROKE_SHARE));
    const runs = lines.map((line) => font.layout(line));
    const width = Math.ceil(Math.max(...runs.map(({ advanceWidth }) => advanceWidth)) * scale + 2 * fontPx);
    const height = Math.ceil(fontPx * (lines.length * LINE_HEIGHT + 1.5));
    const letters = runs.flatMap(({ glyphs, positions, advanceWidth }, row) => {
      let x = (width - advanceWidth * scale) / 2;
      const y = fontPx * (1.2 + row * LINE_HEIGHT);
      return glyphs.map((glyph, index) => {
        const { xAdvance = 0, xOffset = 0, yOffset = 0 } = positions[index] ?? {};
        const at = `translate(${x + xOffset * scale} ${y - yOffset * scale}) scale(${scale} ${-scale})`;
        x += xAdvance * scale;
        return `<path transform="${at}" d="${glyph.path.toSVG()}"/>`;
      });
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <g fill="#111111" stroke="#111111" stroke-width="${stroke / scale}" stroke-linejoin="round">${letters.join('')}</g>
      <g fill="#ffffff">${letters.join('')}</g></svg>`;
    const flat = await sharp(Buffer.from(svg)).png().trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    if (!angle) return { png: flat.data, width: flat.info.width, height: flat.info.height };
    const turned = await sharp(flat.data)
      .rotate(angle, { background: CLEAR })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { png: turned.data, width: turned.info.width, height: turned.info.height };
  }
}
