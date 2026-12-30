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

export const NO_PICTURES: IPictures = { main: null, gallery: [] };

export const picturesOf = ({
  imageUrl,
  images,
}: {
  readonly imageUrl: string;
  readonly images: readonly string[];
}): IPictures => ({ main: { url: imageUrl }, gallery: images.map((url) => ({ url })) });

export const pictureOf = (file: File): IPicture => ({ url: URL.createObjectURL(file), file });

/** Uploads the files among them and answers with all of them at their address on the server. */
export const uploadPictures = async (
  pictures: readonly IPicture[],
  /** Each right to prepare goods has an upload of its own. */
  goods: 'parts' | 'products' = 'products',
): Promise<readonly IPicture[]> => {
  const waiting = pictures.flatMap(({ file }) => (file ? [file] : []));
  if (waiting.length === 0) return pictures;
  const form = new FormData();
  for (const file of waiting) form.append('files', file);
  // The client sends JSON only, and the API describes no body for this upload.
  const response = await fetch(`/api/v1/admin/${goods}/pictures`, { method: 'POST', body: form });
  const answer = (await response.json()) as string[] & components['schemas']['ApiError'];
  const urls = bodyOf<string[]>(response.ok ? { data: answer, response } : { error: answer, response });
  let next = 0;
  return pictures.map((picture) => (picture.file ? { url: urls[next++] ?? '' } : picture));
};
