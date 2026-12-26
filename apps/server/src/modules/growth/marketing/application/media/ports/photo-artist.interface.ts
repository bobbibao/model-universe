import type { IPlacement, IPoint } from '../../../domain/media/photo-text.js';

export interface IPhotoDrawing {
  readonly photo: Uint8Array;
  readonly lines: readonly string[];
  /** The height of the letters as a share of the width of the photo. */
  readonly fontShare: number;
  /** Without one the artist chooses the place. */
  readonly placement?: Omit<IPlacement, 'photoUrl'>;
}

/** Both throw when the photo cannot be read. */
export interface IPhotoArtist {
  /** The photo as a JPG with the lines on it, always whole inside the photo. */
  draw(drawing: IPhotoDrawing): Promise<Uint8Array>;
  /** Where the lines hide least of what the photo shows. */
  findPlace(drawing: IPhotoDrawing): Promise<IPoint>;
}

export const PHOTO_ARTIST = Symbol('PHOTO_ARTIST');
