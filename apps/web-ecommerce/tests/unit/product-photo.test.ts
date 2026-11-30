import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { originalPath, preparePhoto, restoreCleanPhoto } from '../../src/core/server/services/media/ProductPhoto';

const photo = (width: number, height: number, format: 'png' | 'jpeg' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    [format]()
    .toBuffer();

describe('shop product photos', () => {
  it('caps the longer edge at 1600 px and draws no mark', async () => {
    const prepared = await preparePhoto(await photo(3200, 1600));
    expect(await sharp(prepared).metadata()).toMatchObject({ format: 'webp', width: 1600, height: 800 });
    const { data, info } = await sharp(prepared).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => data[(y * info.width + x) * info.channels];
    expect(pixel(info.width - 60, info.height - 40)).toBeGreaterThan(245); // where the logo plate used to be
  });

  it('keeps the format its file name says', async () => {
    expect((await sharp(await preparePhoto(await photo(800, 600, 'jpeg'), '.jpg')).metadata()).format).toBe('jpeg');
  });

  it('puts back the clean original of a stamped photo and leaves other photos alone', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-'));
    process.env.PRIVATE_UPLOAD_DIR = path.join(dir, 'private');
    try {
      const stamped = path.join(dir, 'a.webp');
      fs.writeFileSync(
        stamped,
        await sharp({ create: { width: 900, height: 900, channels: 3, background: '#000000' } })
          .webp()
          .toBuffer(),
      );
      fs.mkdirSync(path.dirname(originalPath(stamped)), { recursive: true });
      fs.writeFileSync(originalPath(stamped), await photo(900, 900));
      expect(await restoreCleanPhoto(stamped)).toBe('restored');
      const { data } = await sharp(fs.readFileSync(stamped)).raw().toBuffer({ resolveWithObject: true });
      expect(data[0]).toBeGreaterThan(245);
      expect(fs.existsSync(originalPath(stamped))).toBe(true);
      const plain = path.join(dir, 'b.webp');
      fs.writeFileSync(
        plain,
        await sharp(await photo(100, 100))
          .webp()
          .toBuffer(),
      );
      expect(await restoreCleanPhoto(plain)).toBe('clean');
    } finally {
      delete process.env.PRIVATE_UPLOAD_DIR;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
