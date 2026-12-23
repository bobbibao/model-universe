export interface IPhotoStorageOptions {
  /** The folder the web server publishes under `/uploads`; `undefined` while the shop named none. */
  readonly uploadFolder: string | undefined;
}

export const PHOTO_STORAGE_OPTIONS = Symbol('PHOTO_STORAGE_OPTIONS');
