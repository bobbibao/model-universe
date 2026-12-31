/** In pixels, the right side up. */
export interface IPictureSize {
  readonly width: number;
  readonly height: number;
}

export interface IPhotoCleaner {
  /** The same picture without what a camera writes into it, such as the place where it was taken. */
  clean(photo: Uint8Array): Promise<Uint8Array>;
  /** Opens the whole picture, not only its first bytes; `null` when it is broken, cut off or far too large to show. */
  measure(photo: Uint8Array): Promise<IPictureSize | null>;
}

export const PHOTO_CLEANER = Symbol('PHOTO_CLEANER');
