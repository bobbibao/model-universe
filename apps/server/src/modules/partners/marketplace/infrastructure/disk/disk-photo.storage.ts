import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type { IPhotoStorage } from '../../application/ports/photo-storage.interface.js';
import { type IPhotoStorageOptions, PHOTO_STORAGE_OPTIONS } from './photo-storage-options.interface.js';

const FOLDER = 'products';
/** The public addresses of today's shop. */
const PUBLIC_PREFIX = `/uploads/${FOLDER}/`;

@Injectable()
export class DiskPhotoStorage implements IPhotoStorage {
  constructor(@Inject(PHOTO_STORAGE_OPTIONS) private readonly options: IPhotoStorageOptions) {}

  async save(bytes: Uint8Array, extension: string): Promise<string> {
    const folder = this.folder();
    const name = `${randomUUID()}${extension}`;
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, name), bytes, { flag: 'wx' });
    return PUBLIC_PREFIX + name;
  }

  async remove(url: string): Promise<void> {
    await rm(join(this.folder(), basename(url)), { force: true });
  }

  private folder(): string {
    if (this.options.uploadFolder === undefined)
      throw new UnavailableError('Uploads are not configured.', { reason: 'UPLOADS_UNAVAILABLE' });
    return join(this.options.uploadFolder, FOLDER);
  }
}
