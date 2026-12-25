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

/** Folded once for each search and each product: a common word finds thousands of them. */
interface IFoldedQuery extends ISearchQuery {
  readonly core: string;
  readonly compactWords: readonly string[];
}
interface IFoldedTexts {
  readonly name: string;
  readonly modelCode: string;
  readonly sku: string;
  readonly brandName: string;
}

const codeScore = (
  { modelCode }: IRankedProduct,
  { plain, compact, core }: IFoldedQuery,
  folded: IFoldedTexts,
): number => {
  const codes = [folded.sku, folded.modelCode].filter(Boolean);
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

const nameScore = (product: IRankedProduct, { plain, compact, core }: IFoldedQuery, name: string): number => {
  if (plain && plainText(product.name).includes(plain)) return 650;
  if (compact && name.includes(compact)) return 600;
  return core && name.includes(core) ? 550 : 0;
};

const wordScore = ({ compactWords }: IFoldedQuery, folded: IFoldedTexts): number => {
  const texts = [folded.name, folded.modelCode, folded.sku, folded.brandName];
  const matched = compactWords.filter((word) => texts.some((text) => text.includes(word))).length;
  return matched > 0 && matched === compactWords.length ? 400 : matched * 70;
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

const scoreOf = (product: IRankedProduct, query: IFoldedQuery): number => {
  const folded = {
    name: compactText(product.name),
    modelCode: compactText(product.modelCode ?? ''),
    sku: compactText(product.sku),
    brandName: compactText(product.brandName),
  };
  return (
    codeScore(product, query, folded) +
    aliasScore(product, query, folded.name) +
    nameScore(product, query, folded.name) +
    wordScore(query, folded) +
    kindScore(product, query) +
    (product.stock > 0 ? 15 : 0) +
    Math.min(10, product.sold * 0.1)
  );
};

/** The products that really match, the best first. */
export const rankBySearch = <T extends IRankedProduct>(products: readonly T[], text: string): T[] => {
  const understood = understandSearch(text);
  const compactWords = understood.coreWords.map(compactText);
  const query = { ...understood, compactWords, core: compactWords.join('') };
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
