/** The page of a model, with one of its conditions chosen unless it is the first one. */
export const unitPath = (canonical: { readonly id: number; readonly slug: string }, unitId: number): string =>
  `/san-pham/${canonical.slug}${unitId === canonical.id ? '' : `?tinh-trang=${String(unitId)}`}`;
