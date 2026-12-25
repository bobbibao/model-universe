import { Injectable } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import type { IPhotoCleaner } from '../../application/ports/photo-cleaner.interface.js';

const QUALITY = 90;

/** What no program can open shows nobody a place either. */
const unreadable = (): Partial<Metadata> => ({});

@Injectable()
export class SharpPhotoCleaner implements IPhotoCleaner {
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
}
