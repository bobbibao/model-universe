export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export type PictureType = (typeof PICTURE_TYPES)[number];
export type FileType = PictureType | (typeof VIDEO_TYPES)[number];

export const EXTENSIONS: Readonly<Record<FileType, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

/** As many first bytes as `fileTypeOf` looks at. */
export const SIGNATURE_BYTES = 12;

export const isPicture = (type: FileType): type is PictureType => type.startsWith('image/');

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** What a file is by its first bytes, whatever its name or its sender says; `null` when the shop does not take it. */
export const fileTypeOf = (bytes: Uint8Array): FileType | null => {
  const hex = Buffer.from(bytes.subarray(0, SIGNATURE_BYTES)).toString('hex');
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 12) === 'WEBP') return 'image/webp';
  if (hex.startsWith('1a45dfa3')) return 'video/webm';
  if (text(bytes, 4, 8) === 'ftyp') return text(bytes, 8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  return null;
};
