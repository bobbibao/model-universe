/** Words of many models, which say nothing about which one is meant. */
const COMMON_WORDS = new Set('gundam gunpla model kit mo hinh phien ban chinh hang trai phai tren duoi'.split(' '));
/** One word alone is a name from this length on: "destiny", not "tay". */
const MIN_NAME_LENGTH = 4;

interface ISoldModel {
  readonly id: number;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly modelFamilyId: number | null;
  readonly isNew: boolean;
}

const keyOf = ({ id, brandName, modelCode, modelFamilyId }: ISoldModel): string => {
  if (modelFamilyId !== null) return `family:${modelFamilyId}`;
  return modelCode ? `code:${brandName}:${modelCode}`.toLowerCase() : `product:${id}`;
};

/** New and second-hand units of a model are one line: that of the new one, where there is one. */
export const oneOfEach = <T extends ISoldModel>(products: readonly T[]): T[] => {
  const chosen = new Map<string, T>();
  for (const product of products) {
    const key = keyOf(product);
    const earlier = chosen.get(key);
    if (!earlier || (product.isNew && !earlier.isNew)) chosen.set(key, product);
  }
  return [...chosen.values()];
};

const wordsOf = (text: string): string[] =>
  text.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== '' && !COMMON_WORDS.has(word));

/** How many words next to each other the two texts share at most; 0 when that is no name. */
const sharedRun = (words: readonly string[], name: readonly string[]): number => {
  const text = ` ${name.join(' ')} `;
  for (let size = words.length; size > 0; size -= 1)
    for (let start = 0; start + size <= words.length; start += 1) {
      const run = words.slice(start, start + size);
      const isName = size > 1 || (run[0] ?? '').length >= MIN_NAME_LENGTH;
      if (isName && text.includes(` ${run.join(' ')} `)) return size;
    }
  return 0;
};

/**
 * The models that the name of a part speaks of: "Áo choàng vải Lữ Bố" shares most with the models of "Lữ Bố". All texts
 * come without marks and in small letters. In the order they came; only those that share the most.
 */
export const spokenOf = <T extends { readonly names: readonly string[] }>(
  models: readonly T[],
  partName: string,
): T[] => {
  const words = wordsOf(partName);
  const runs = models.map(({ names }) => Math.max(0, ...names.map((name) => sharedRun(words, wordsOf(name)))));
  const longest = Math.max(0, ...runs);
  return longest === 0 ? [] : models.filter((_, index) => runs[index] === longest);
};
