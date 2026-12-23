/** A picture of the goods its uploader agreed to publish. */
export interface INewListingPhoto {
  readonly ownerUserId: number;
  readonly url: string;
  readonly sha256: string;
  readonly originalName: string;
  readonly publicationConsentAt: Date;
}

export interface IListingPhoto extends INewListingPhoto {
  readonly id: number;
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((byte, index) => bytes[offset + index] === byte);
const ascii = (text: string): number[] => Array.from(text, (character) => character.charCodeAt(0));

/** The file extension of a JPG, PNG or WebP picture, by its first bytes and not by what the client says. */
export const pictureExtension = (bytes: Uint8Array): '.jpg' | '.png' | '.webp' | null => {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return '.jpg';
  if (startsWith(bytes, [0x89, ...ascii('PNG\r\n'), 0x1a, 0x0a])) return '.png';
  return startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8) ? '.webp' : null;
};
