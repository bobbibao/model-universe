import { Injectable } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import type { IPhotoCleaner, IPictureSize } from '../../application/ports/photo-cleaner.interface.js';

const QUALITY = 90;
/** More than any phone makes. A small file can unpack to far more, and fill the memory. */
const MAX_PIXELS = 100_000_000;

/** What no program can open shows nobody a place either. */
const unreadable = (): Partial<Metadata> => ({});

@Injectable()
export class PhotoCleaner implements IPhotoCleaner {
  async clean(photo: Uint8Array): Promise<Uint8Array> {
    const image = sharp(photo, { animated: true });
    const { format, exif, xmp, iptc } = await image.metadata().catch(unreadable);
    // A picture without any is not compressed a second time.
    if (!format || !(exif ?? xmp ?? iptc)) return photo;
    // Which side is up is part of what gets lost, so the pixels are turned first.
    return image
      .autoOrient()
      .keepIccProfile()
      .toFormat(format, format === 'png' ? {} : { quality: QUALITY })
      .toBuffer();
  }

  async measure(photo: Uint8Array): Promise<IPictureSize | null> {
    const image = sharp(photo, { failOn: 'error', limitInputPixels: MAX_PIXELS });
    try {
      // The size stands at the start of a file; only the statistics read all of it.
      await image.stats();
      const { width, height } = (await image.metadata()).autoOrient;
      return { width, height };
    } catch {
      return null;
    }
  }
}
