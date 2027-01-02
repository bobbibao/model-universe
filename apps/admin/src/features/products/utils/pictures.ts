import { arrayMove } from '@dnd-kit/sortable';
import type { components } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';

/** One the server has, or a file that waits for the product to be saved. */
export interface IPicture {
  /** What the page shows. */
  readonly url: string;
  readonly file?: File;
}

export interface IPictures {
  readonly main: IPicture | null;
  readonly gallery: readonly IPicture[];
}

export interface IAddPicturesResult {
  readonly pictures: readonly IPicture[];
  readonly wrongType: number;
  readonly overLimit: number;
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const ACCEPTED_TYPES: ReadonlySet<string> = new Set(PHOTO_TYPES);

/** One main photo and ten more. */
export const MAX_PICTURES = 11;
const FILES_PER_UPLOAD = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 2400;

export const NO_PICTURES: IPictures = { main: null, gallery: [] };

export const pictureListOf = ({ main, gallery }: IPictures): readonly IPicture[] =>
  main ? [main, ...gallery] : [...gallery];

export const picturesFrom = (list: readonly IPicture[]): IPictures => ({
  main: list[0] ?? null,
  gallery: list.slice(1),
});

export const picturesOf = ({
  imageUrl,
  images,
}: {
  readonly imageUrl: string;
  readonly images: readonly string[];
}): IPictures => picturesFrom((imageUrl ? [imageUrl, ...images] : [...images]).map((url) => ({ url })));

export const pictureOf = (file: File): IPicture => ({ url: URL.createObjectURL(file), file });

/** The same address can be stored twice on a product, so a tile id includes its occurrence count. */
export const pictureIdsOf = (pictures: readonly IPicture[]): readonly string[] =>
  pictures.map(
    (picture, index) =>
      `${picture.url}#${pictures.slice(0, index).filter((earlier) => earlier.url === picture.url).length}`,
  );

/** Adds usable files after the existing photos in natural file-name order, counting skipped files. */
export const addPictures = (current: readonly IPicture[], files: readonly File[]): IAddPicturesResult => {
  const usable = files
    .filter((file) => ACCEPTED_TYPES.has(file.type))
    .sort((first, second) => first.name.localeCompare(second.name, 'vi', { numeric: true }));
  const added = usable.slice(0, Math.max(0, MAX_PICTURES - current.length));
  return {
    pictures: [...current, ...added.map(pictureOf)],
    wrongType: files.length - usable.length,
    overLimit: usable.length - added.length,
  };
};

export const movePicture = (pictures: readonly IPicture[], from: number, to: number): readonly IPicture[] => {
  if (from === to || from < 0 || to < 0 || from >= pictures.length || to >= pictures.length) return pictures;
  return arrayMove([...pictures], from, to);
};

export const makeMainPicture = (pictures: readonly IPicture[], index: number): readonly IPicture[] =>
  movePicture(pictures, index, 0);

export const removePicture = (pictures: readonly IPicture[], index: number): readonly IPicture[] =>
  pictures.filter((_, other) => other !== index);

// A camera photo over the server's 5 MB limit is scaled down first. One the browser cannot read is sent as it is.
const withinSizeLimit = async (file: File): Promise<File> => {
  if (file.size <= MAX_FILE_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const longest = Math.max(bitmap.width, bitmap.height);
      if (longest <= 0) return file;
      const scale = Math.min(1, MAX_EDGE / longest);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/webp', 0.9);
      });
      if (!blob) return file;
      // A browser that cannot write WebP answers with PNG; the MIME type follows the encoded bytes.
      const type = blob.type || 'image/webp';
      return new File([blob], file.name, { type });
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
};

type Goods = 'products' | 'parts';

/** What stands before the api refuses a file that is too large, and answers with no reason. */
const TOO_LARGE: components['schemas']['ApiError'] = {
  error: 'The photos are too large.',
  code: 'invalid_request',
  reason: 'FILE_SIZE',
};

const uploadGroup = async (files: readonly File[], goods: Goods): Promise<readonly string[]> => {
  const form = new FormData();
  for (const file of files) form.append('files', file);
  // The client sends JSON only, and the API describes no body for this upload.
  const response = await fetch(`/api/v1/admin/${goods}/pictures`, { method: 'POST', body: form });
  // A refusal from before the api is a page or nothing at all.
  const answer = (await response.json().catch(() => undefined)) as
    (string[] & components['schemas']['ApiError']) | undefined;
  if (response.ok) return bodyOf<string[]>({ response, ...(answer && { data: answer }) });
  const error = response.status === 413 ? TOO_LARGE : answer;
  return bodyOf<string[]>({ response, ...(error && { error }) });
};

/** Uploads pending files in groups of 5 and answers with all pictures in their original order. */
export const uploadPictures = async (
  pictures: readonly IPicture[],
  goods: Goods = 'products',
): Promise<readonly IPicture[]> => {
  const waiting = pictures.flatMap(({ file }) => (file ? [file] : []));
  if (waiting.length === 0) return pictures;
  const uploaded: string[] = [];
  for (let start = 0; start < waiting.length; start += FILES_PER_UPLOAD) {
    const files = await Promise.all(waiting.slice(start, start + FILES_PER_UPLOAD).map(withinSizeLimit));
    uploaded.push(...(await uploadGroup(files, goods)));
  }
  let next = 0;
  return pictures.map((picture) => (picture.file ? { url: uploaded[next++] ?? '' } : picture));
};
