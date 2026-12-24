import { type ISearchQuery, understandSearch } from './search-query.policy.js';
import { compactText, plainText } from './search-text.js';

/** Below it a product only shares a common word with the search. */
const MIN_SCORE = 120;
const FIGURE_WORDS = new Set(['figure', 'fig', 'metalbuild', 'mb']);
const KIT_WORDS = new Set(['kit', 'laprap']);

export interface IRankedProduct {
  readonly id: number;
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly sku: string;
  readonly stock: number;
  readonly sold: number;
  readonly assemblyState: string;
}

const codeScore = ({ modelCode, sku }: IRankedProduct, { plain, compact }: ISearchQuery, core: string): number => {
  const codes = [compactText(sku), compactText(modelCode ?? '')].filter(Boolean);
  if (codes.includes(compact)) return 1000;
  if (codes.includes(core)) return 950;
  return modelCode && plain.includes(plainText(modelCode)) ? 850 : 0;
};

const aliasScore = (
  { modelCode, brandName }: IRankedProduct,
  { characters, brands, modelCodes }: ISearchQuery,
  name: string,
): number => {
  const isNamed = characters.some((character) =>
    [character.name, character.vietnameseName].some((alias) => name.includes(compactText(alias))),
  );
  return (
    (modelCode && modelCodes.includes(modelCode) ? 800 : 0) +
    (isNamed ? 750 : 0) +
    (brands.includes(brandName) ? 300 : 0)
  );
};

const nameScore = (product: IRankedProduct, { plain, compact }: ISearchQuery, core: string, name: string): number => {
  if (plain && plainText(product.name).includes(plain)) return 650;
  if (compact && name.includes(compact)) return 600;
  return core && name.includes(core) ? 550 : 0;
};

const wordScore = (product: IRankedProduct, { coreWords }: ISearchQuery): number => {
  const texts = [product.name, product.modelCode ?? '', product.sku, product.brandName].map(compactText);
  const matched = coreWords.filter((word) => texts.some((text) => text.includes(compactText(word)))).length;
  return matched > 0 && matched === coreWords.length ? 400 : matched * 70;
};

const kindScore = ({ name, assemblyState }: IRankedProduct, { descriptors }: ISearchQuery): number => {
  const lowerName = name.toLowerCase();
  const isFigure = assemblyState === 'assembled' || lowerName.includes('metal build') || lowerName.includes('figure');
  const isKit = assemblyState === 'unassembled' || lowerName.includes('kit');
  return (
    (isFigure && descriptors.some((word) => FIGURE_WORDS.has(word)) ? 60 : 0) +
    (isKit && descriptors.some((word) => KIT_WORDS.has(word)) ? 60 : 0)
  );
};

const scoreOf = (product: IRankedProduct, query: ISearchQuery): number => {
  const core = compactText(query.coreWords.join(''));
  const name = compactText(product.name);
  return (
    codeScore(product, query, core) +
    aliasScore(product, query, name) +
    nameScore(product, query, core, name) +
    wordScore(product, query) +
    kindScore(product, query) +
    (product.stock > 0 ? 15 : 0) +
    Math.min(10, product.sold * 0.1)
  );
};

/** The products that really match, the best first. */
export const rankBySearch = <T extends IRankedProduct>(products: readonly T[], text: string): T[] => {
  const query = understandSearch(text);
  return products
    .map((product) => ({ product, score: scoreOf(product, query) }))
    .filter(({ score }) => score >= MIN_SCORE)
    .toSorted(
      (a, b) =>
        b.score - a.score ||
        Number(b.product.stock > 0) - Number(a.product.stock > 0) ||
        b.product.sold - a.product.sold ||
        a.product.id - b.product.id,
    )
    .map(({ product }) => product);
};
