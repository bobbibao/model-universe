/** Reads photos that are not in the storage of the shop: older products link to them. */
export interface IPhotoDownload {
  /** `null` when there is no photo of a usable size at this address. */
  download(url: string): Promise<Uint8Array | null>;
}

export const PHOTO_DOWNLOAD = Symbol('PHOTO_DOWNLOAD');
