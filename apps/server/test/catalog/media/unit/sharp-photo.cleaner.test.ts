import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { PhotoCleaner } from '#modules/catalog/media/infrastructure/sharp/photo.cleaner.js';

const cleaner = new PhotoCleaner();
const plain = () => sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } });
const PLACE = { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 50/1 30/1' } };

const pngPart = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
};

/** A square with one bit for a pixel, written by hand: sharp needs seconds to make a large one. */
const blackPng = (side: number): Buffer => {
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  const rows = deflateSync(Buffer.alloc(side * (1 + Math.ceil(side / 8))));
  const start = Buffer.from('89504e470d0a1a0a', 'hex');
  return Buffer.concat([start, pngPart('IHDR', header), pngPart('IDAT', rows), pngPart('IEND', Buffer.alloc(0))]);
};

it.each(['jpeg', 'png', 'webp'] as const)('takes the place out of a %s photo and keeps it upright', async (format) => {
  const photo = await plain().withExif(PLACE).withMetadata({ orientation: 6 }).toFormat(format).toBuffer();
  expect((await sharp(photo).metadata()).exif).toBeDefined();
  const clean = await sharp(await cleaner.clean(photo)).metadata();
  expect(clean).toMatchObject({ format, width: 20, height: 40 });
  expect([clean.exif, clean.xmp, clean.iptc, clean.orientation]).toEqual([undefined, undefined, undefined, undefined]);
});

it('leaves a picture alone that says nothing, or that nobody can open', async () => {
  const photo = await plain().jpeg().toBuffer();
  expect(await cleaner.clean(photo)).toBe(photo);
  const broken = Buffer.from('ffd8ffe0', 'hex');
  expect(await cleaner.clean(broken)).toBe(broken);
});

it('measures a picture only when all of it opens', async () => {
  for (const format of ['jpeg', 'png', 'webp'] as const) {
    const photo = await plain().toFormat(format).toBuffer();
    expect(await cleaner.measure(photo)).toEqual({ width: 40, height: 20 });
  }
  expect(await cleaner.measure(Buffer.from('89504e470d0a1a0a0000', 'hex'))).toBeNull();
  const noise = { type: 'gaussian', mean: 128, sigma: 30 } as const;
  const large = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#c33', noise } })
    .png()
    .toBuffer();
  expect(await cleaner.measure(large)).toEqual({ width: 200, height: 200 });
  expect(await cleaner.measure(large.subarray(0, large.length / 2))).toBeNull();
});

it('opens no picture that would fill the memory', async () => {
  expect(await cleaner.measure(blackPng(120))).toEqual({ width: 120, height: 120 });
  const huge = blackPng(12_000);
  expect(huge.length).toBeLessThan(5 * 1024 * 1024);
  expect(await cleaner.measure(huge)).toBeNull();
});
