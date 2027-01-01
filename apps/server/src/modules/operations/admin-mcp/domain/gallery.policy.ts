import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

/** What can be done with the pictures of a product, one thing at a time. */
export const PICTURE_ACTIONS = ['append', 'replace_main', 'replace_gallery', 'reorder', 'remove'] as const;
export type PictureAction = (typeof PICTURE_ACTIONS)[number];

/** Beside the main one, as on the admin site. */
export const MAX_MORE_PICTURES = 10;

/** The main one first, then the others in the order customers see them. */
export type Gallery = readonly [main: string, ...others: string[]];

interface IGalleryChange {
  readonly action: PictureAction;
  readonly pictures: readonly string[];
  /** For `replace_main`: the old one becomes the first of the others. */
  readonly isOldMainKept: boolean;
}

const refuse = (message: string, reason: string): never => {
  throw new InvalidRequestError(message, { reason });
};

const changed = ([main, ...others]: Gallery, { action, pictures, isOldMainKept }: IGalleryChange): Gallery => {
  const all = [...new Set([main, ...others])];
  const [first, ...rest] = pictures;
  switch (action) {
    case 'append':
      return [main, ...others, ...pictures.filter((picture) => !all.includes(picture))];
    case 'replace_main':
      if (first === undefined || rest.length) return refuse('Name the one new main picture.', 'ONE_PICTURE_NEEDED');
      return [first, ...(isOldMainKept ? all : others).filter((picture) => picture !== first)];
    case 'replace_gallery':
      return [main, ...pictures.filter((picture) => picture !== main)];
    case 'reorder':
      if (first === undefined || pictures.length !== all.length || !all.every((picture) => pictures.includes(picture)))
        return refuse('Name all pictures of the product, each one once, in their new order.', 'PICTURES_DIFFER');
      return [first, ...rest];
    case 'remove':
      if (pictures.includes(main))
        return refuse('A product needs its main picture. Replace it instead.', 'MAIN_PICTURE_NEEDED');
      if (!pictures.every((picture) => others.includes(picture)))
        return refuse('The product does not have this picture.', 'PICTURES_DIFFER');
      return [main, ...others.filter((picture) => !pictures.includes(picture))];
  }
};

/** The pictures a product shows after the change. It names no picture twice, and refuses a change that changes nothing. */
export const changeGallery = (gallery: Gallery, change: IGalleryChange): Gallery => {
  const [main, ...others] = changed(gallery, change);
  const next: Gallery = [main, ...new Set(others)];
  if (next.length - 1 > MAX_MORE_PICTURES)
    refuse(`A product has at most ${MAX_MORE_PICTURES} pictures beside the main one.`, 'TOO_MANY_PICTURES');
  if (next.length === gallery.length && next.every((picture, index) => picture === gallery[index]))
    throw new ConflictError('The product shows exactly these pictures already.', { reason: 'CONTENT_UNCHANGED' });
  return next;
};
