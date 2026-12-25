import sharp from 'sharp';
import { expect, it } from 'vitest';
import { SharpPhotoCleaner } from '#modules/catalog/media/infrastructure/sharp/sharp-photo.cleaner.js';

const cleaner = new SharpPhotoCleaner();
const plain = () => sharp({ create: { width: 40, height: 20, channels: 3, background: '#c33' } });
const PLACE = { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 50/1 30/1' } };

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
