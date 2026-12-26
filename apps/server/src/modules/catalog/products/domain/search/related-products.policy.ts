export type RelatedReason = 'brand' | 'category' | 'discover' | 'price' | 'scale';

/** The most products one page shows. */
const MAX_RELATED = 8;
const DEFAULT_RELATED = 4;
const SAME_PRICE_DISTANCE = 0.3;
const COMMON_WORDS = new Set(['gundam', 'model', 'edition', 'mô', 'hình']);

export interface IComparedProduct {
  readonly id: number;
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly scale: string | null;
  readonly categoryId: number | null;
  readonly modelFamilyId: number | null;
  readonly itemType: string;
  readonly assemblyState: string;
  readonly salePriceVnd: number;
  readonly stock: number;
  readonly sold: number;
}

const normalized = (text: string): string => text.trim().toLowerCase();
const modelOf = ({ brandName, modelCode }: IComparedProduct): string | null =>
  modelCode ? `${normalized(brandName)}:${normalized(modelCode)}` : null;
const wordsOf = (name: string): Set<string> =>
  new Set(
    normalized(name)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !COMMON_WORDS.has(word)),
  );

/** Of each other model only the condition that is closest to the source: its type first, then its price. */
export const oneOfEachModel = <T extends IComparedProduct>(source: IComparedProduct, candidates: readonly T[]): T[] => {
  const distance = (product: T) =>
    (product.itemType === source.itemType ? 0 : 1e12) + Math.abs(product.salePriceVnd - source.salePriceVnd);
  const closest = new Map<string, T>();
  for (const candidate of candidates) {
    const { id, modelFamilyId } = candidate;
    if (modelFamilyId !== null && modelFamilyId === source.modelFamilyId) continue;
    const key = modelFamilyId === null ? `product:${id}` : `family:${modelFamilyId}`;
    const previous = closest.get(key);
    if (!previous || distance(candidate) < distance(previous)) closest.set(key, candidate);
  }
  return [...closest.values()];
};

/** By what the products are; nothing is said about what other customers bought. */
export const rankRelated = <T extends IComparedProduct>(
  source: IComparedProduct,
  candidates: readonly T[],
  limit = DEFAULT_RELATED,
): { readonly product: T; readonly reason: RelatedReason }[] => {
  const sourceWords = wordsOf(source.name);
  const scored = candidates
    .filter(({ id, stock }) => stock > 0 && id !== source.id)
    .map((product) => {
      const isSameCategory = source.categoryId !== null && source.categoryId === product.categoryId;
      const isSameBrand = !!source.brandName && normalized(source.brandName) === normalized(product.brandName);
      const isSameScale = !!source.scale && source.scale === product.scale;
      const words = wordsOf(product.name);
      const shared = [...sourceWords].filter((word) => words.has(word)).length;
      const priceDistance =
        source.salePriceVnd > 0 && product.salePriceVnd > 0
          ? Math.abs(Math.log(product.salePriceVnd / source.salePriceVnd))
          : Number.POSITIVE_INFINITY;
      const score =
        (isSameCategory ? 40 : 0) +
        (isSameBrand ? 25 : 0) +
        (isSameScale ? 18 : 0) +
        (shared / Math.max(1, sourceWords.size, words.size)) * 18 +
        Math.max(0, 12 * (1 - priceDistance)) +
        (source.assemblyState === product.assemblyState ? 4 : 0) +
        Math.min(3, Math.log1p(product.sold) / 3);
      let reason: RelatedReason = priceDistance < SAME_PRICE_DISTANCE ? 'price' : 'discover';
      if (isSameScale) reason = 'scale';
      if (isSameBrand) reason = 'brand';
      if (isSameCategory) reason = 'category';
      return { product, reason, score };
    })
    .toSorted((a, b) => b.score - a.score || a.product.id - b.product.id);
  const seen = new Set([modelOf(source)]);
  const related: { readonly product: T; readonly reason: RelatedReason }[] = [];
  for (const { product, reason } of scored) {
    const model = modelOf(product);
    if (model !== null && seen.has(model)) continue;
    seen.add(model);
    related.push({ product, reason });
  }
  return related.slice(0, Math.min(MAX_RELATED, limit));
};
