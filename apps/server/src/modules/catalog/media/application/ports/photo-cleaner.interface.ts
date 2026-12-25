export interface IPhotoCleaner {
  /** The same picture without what a camera writes into it, such as the place where it was taken. */
  clean(photo: Uint8Array): Promise<Uint8Array>;
}

export const PHOTO_CLEANER = Symbol('PHOTO_CLEANER');
