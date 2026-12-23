export interface IPhotoStorageOptions {
  /** The folder the web server publishes under `/uploads`; `null` while the shop named none. */
  readonly uploadFolder: string | null;
}

export const PHOTO_STORAGE_OPTIONS = Symbol('PHOTO_STORAGE_OPTIONS');
