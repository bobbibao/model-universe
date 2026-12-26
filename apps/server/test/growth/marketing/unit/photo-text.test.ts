import sharp, { type Region } from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultPhotoText,
  linesOf,
  shortPrice,
  tidyPlacements,
} from '#modules/growth/marketing/domain/media/photo-text.js';
import {
  readPhotoText,
  writePhotoText,
} from '#modules/growth/marketing/infrastructure/persistence/media/photo-text.schema.js';
import { findCalmPlace } from '#modules/growth/marketing/infrastructure/photos/calm-place.js';
import { HttpsPhotoDownload } from '#modules/growth/marketing/infrastructure/photos/https-photo.download.js';
import { SharpPhotoArtist } from '#modules/growth/marketing/infrastructure/photos/sharp-photo.artist.js';

const plain = (width: number, height: number, background = '#203040') =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();
const brightest = async (photo: Uint8Array, area?: Region): Promise<number> => {
  const image = area ? sharp(photo).extract(area) : sharp(photo);
  return (await image.greyscale().raw().toBuffer()).reduce((most, value) => Math.max(most, value), 0);
};

describe('the text on photos', () => {
  it('writes prices the way the shop does', () => {
    expect([550_000, 1_250_000, 666_667, 0].map(shortPrice)).toEqual(['550k', '1.250k', '666.667đ', '']);
  });

  it('fills in the price and drops blank lines', () => {
    expect(linesOf('aobing full k box\n{gia}\n\n2 rồng + base 800k', 600_000)).toEqual([
      'aobing full k box',
      '600k',
      '2 rồng + base 800k',
    ]);
    expect(linesOf(defaultPhotoText(true).text, 550_000)).toEqual(['new 550k']);
    expect(linesOf(defaultPhotoText(false).text, 550_000)).toEqual(['2hand 550k']);
  });

  it('keeps the size and the turn on each photo within bounds, and the first place of a photo', () => {
    const placed = (photoUrl: string, x: number, y: number, scale: number, angle: number) => ({
      photoUrl,
      x,
      y,
      scale,
      angle,
    });
    expect(
      tidyPlacements([
        placed('/a.jpg', 1.4, -2, 9, 370),
        placed('/a.jpg', 0.2, 0.2, 1, 0),
        placed('/b.jpg', 0.5, 0.5, 0.1, -200),
        placed('/c.jpg', 0.5, 0.5, 1, -180),
      ]),
    ).toEqual([
      placed('/a.jpg', 1, 0, 3, 10),
      placed('/b.jpg', 0.5, 0.5, 0.4, 160),
      placed('/c.jpg', 0.5, 0.5, 1, 180),
    ]);
  });

  it('is read as today’s shop stored it, and passed over when it is too long', () => {
    const stored = {
      enabled: true,
      text: 'new {gia}',
      size: 'huge',
      positions: [{ src: '/a.jpg', x: 0.5, y: 0.25 }, { src: 5, x: 0.5, y: 0.5 }, null],
    };
    const read = readPhotoText(stored);
    expect(read).toEqual({
      isEnabled: true,
      text: 'new {gia}',
      size: 'm',
      placements: [{ photoUrl: '/a.jpg', x: 0.5, y: 0.25, scale: 1, angle: 0 }],
    });
    expect(read && readPhotoText(writePhotoText(read))).toEqual(read);
    expect(readPhotoText({ ...stored, text: 'x'.repeat(121) })).toBeNull();
    expect(readPhotoText({ ...stored, text: 'a\nb\nc\nd\ne' })).toBeNull();
    expect(readPhotoText(null)).toBeNull();
  });
});

describe('the artist', () => {
  const artist = new SharpPhotoArtist();

  it('writes on the photo without changing its size', async () => {
    const photo = await plain(400, 300);
    const drawn = await artist.draw({
      photo,
      lines: ['new 550k'],
      fontShare: 0.09,
      placement: { x: 0.5, y: 0.2, scale: 1, angle: 0 },
    });
    expect(await sharp(drawn).metadata()).toMatchObject({ width: 400, height: 300, format: 'jpeg' });
    expect(await brightest(drawn, { left: 0, top: 0, width: 400, height: 150 })).toBeGreaterThan(200);
    expect(await brightest(drawn, { left: 0, top: 150, width: 400, height: 150 })).toBeLessThan(100);
  });

  it('keeps turned, large and long text inside the photo', async () => {
    const photo = await plain(400, 400);
    const drawn = await artist.draw({
      photo,
      lines: ['một dòng chữ rất dài & <đậm> “ưỡn ẹo”', '2 rồng + base 800k'],
      fontShare: 0.12,
      placement: { x: 1, y: 1, scale: 3, angle: 45 },
    });
    expect((await sharp(drawn).metadata()).width).toBe(400);
    expect(await brightest(drawn)).toBeGreaterThan(200);
    expect(await brightest(drawn, { left: 0, top: 396, width: 400, height: 4 })).toBeLessThan(100);
  });

  it('puts the text away from the model: a busy top sends it to the bottom', async () => {
    const side = 300;
    const pixels = Buffer.alloc(side * side * 3, 128);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < side; x++) pixels.fill((x + y) % 2 ? 255 : 0, (y * side + x) * 3, (y * side + x) * 3 + 3);
    const busy = await sharp(pixels, { raw: { width: side, height: side, channels: 3 } })
      .png()
      .toBuffer();
    const box = { width: 0.5, height: 0.12 };
    expect((await findCalmPlace(busy, box)).y).toBeGreaterThan(0.6);
    expect(await findCalmPlace(await plain(side, side, '#808080'), box)).toEqual({ x: 0.5, y: 0.09 });
  });

  it('refuses what is no picture', async () => {
    await expect(artist.findPlace({ photo: Buffer.from('text'), lines: ['a'], fontShare: 0.09 })).rejects.toThrow();
  });
});

describe('a photo of another site', () => {
  const answer = (body: Uint8Array<ArrayBuffer>, type = 'image/png') => {
    const fetched = vi.fn(() => Promise.resolve(new Response(body, { headers: { 'content-type': type } })));
    vi.stubGlobal('fetch', fetched);
    return fetched;
  };
  const download = (url = 'https://elsewhere.example/a.png') => new HttpsPhotoDownload().download(url);
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is read over https only, and only a picture of a usable size', async () => {
    const fetched = answer(new Uint8Array([1, 2, 3]));
    expect(await download()).toEqual(Buffer.from([1, 2, 3]));
    expect(await download('http://elsewhere.example/a.png')).toBeNull();
    expect(fetched).toHaveBeenCalledTimes(1);
    answer(new Uint8Array(3), 'text/html');
    expect(await download()).toBeNull();
    answer(new Uint8Array(15 * 1024 * 1024 + 1));
    expect(await download()).toBeNull();
  });
});
