/** Keeps the public picture files. */
export interface IPhotoStorage {
  /** Answers with the public path of the picture. */
  save(bytes: Uint8Array, extension: string): Promise<string>;
  remove(url: string): Promise<void>;
}

export const PHOTO_STORAGE = Symbol('PHOTO_STORAGE');
