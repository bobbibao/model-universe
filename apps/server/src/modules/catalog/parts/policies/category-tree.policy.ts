import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

export interface ICategoryPlace {
  readonly id: number;
  readonly parentId: number | null;
  readonly isActive: boolean;
}

/** The start of a SKU, so it is short and has only capital letters and digits. */
const SKU_CODE = /^[A-Z0-9]{2,6}$/;

/** The categories and everything below them. */
export const withBelow = (categories: readonly ICategoryPlace[], ids: Iterable<number>): ReadonlySet<number> => {
  const found = new Set(ids);
  let size = 0;
  while (found.size > size) {
    size = found.size;
    for (const { id, parentId } of categories) if (parentId !== null && found.has(parentId)) found.add(id);
  }
  return found;
};

/** From the top one down to the category itself. */
export const pathOf = <T extends ICategoryPlace>(categories: readonly T[], id: number): T[] => {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const path: T[] = [];
  let current = byId.get(id);
  while (current && !path.includes(current)) {
    path.unshift(current);
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return path;
};

/** Customers see a category when nothing above it is hidden. */
export const shownCategories = <T extends ICategoryPlace>(categories: readonly T[]): T[] =>
  categories.filter(({ id }) => pathOf(categories, id).every(({ isActive }) => isActive));

/** A category may go anywhere but into itself or below itself. `id` is `null` for a new one. */
export const assertPlace = (
  categories: readonly ICategoryPlace[],
  id: number | null,
  { parentId, code }: { readonly parentId: number | null; readonly code: string },
): void => {
  if (parentId === null) {
    if (!SKU_CODE.test(code))
      throw new InvalidRequestError('The code of a top category has 2 to 6 letters or digits.', {
        reason: 'CATEGORY_CODE_INVALID',
      });
    return;
  }
  if (!categories.some((category) => category.id === parentId))
    throw new InvalidRequestError('Choose an existing parent category.', { reason: 'CATEGORY_UNKNOWN' });
  if (id !== null && withBelow(categories, [id]).has(parentId))
    throw new ConflictError('A category cannot be below itself.', { reason: 'CATEGORY_LOOP' });
};
