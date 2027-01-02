import { BRANDS, CHARACTERS, type ICharacterAliases } from './search-aliases.js';
import { compactText, plainText, withoutAccents, wordsOf } from './search-text.js';

const MAX_WORDS = 8;

/** Words that say what kind of thing is meant, not which one: "mô hình", "figure", "chính hãng". */
const DESCRIPTORS = new Set(
  (
    'mo hinh mohinh figure fig kit lap rap laprap do choi dochoi gundam gunpla chinh hang chinhhang phien ban ' +
    'phienban ver version mau color metal build metalbuild mb scale ti le tile gia tot full box fullbox'
  ).split(' '),
);
const isDescriptor = (word: string): boolean => DESCRIPTORS.has(compactText(word));

const CHARACTER_BY_NAME = new Map(
  CHARACTERS.flatMap((character) =>
    [character.name, character.vietnameseName, ...character.aliases].map((name) => [compactText(name), character]),
  ),
);
const CHARACTER_BY_CODE = new Map(
  CHARACTERS.flatMap((character) => character.modelCodes.map((code) => [compactText(code), character])),
);
const BRAND_BY_NAME = new Map(
  BRANDS.flatMap(({ name, aliases }) => [name, ...aliases].map((alias) => [compactText(alias), name])),
);

/** What somebody typed, understood with the names the shop knows. */
export interface ISearchQuery {
  readonly plain: string;
  readonly compact: string;
  /** What is looked for, without the words for its kind. */
  readonly coreWords: readonly string[];
  readonly descriptors: readonly string[];
  readonly characters: readonly ICharacterAliases[];
  readonly brands: readonly string[];
  readonly modelCodes: readonly string[];
}

export const understandSearch = (text: string): ISearchQuery => {
  const words = wordsOf(text);
  const descriptors = words.filter(isDescriptor);
  // "Mô hình" alone is what is looked for.
  const isOnlyDescriptors = descriptors.length === words.length;
  const coreWords = isOnlyDescriptors ? words : words.filter((word) => !isDescriptor(word));
  const compact = compactText(text);
  const compactCore = compactText(coreWords.join(''));
  const pairs = coreWords.slice(1).map((word, index) => compactText(`${coreWords[index] ?? ''}${word}`));
  const singles = coreWords.map(compactText);

  const characters = new Set<ICharacterAliases>();
  const brands = new Set<string>();
  for (const whole of [compact, compactCore]) {
    const character = CHARACTER_BY_NAME.get(whole) ?? CHARACTER_BY_CODE.get(whole);
    if (character) characters.add(character);
  }
  for (const name of [...singles, ...pairs]) {
    const character = CHARACTER_BY_NAME.get(name);
    if (character) characters.add(character);
  }
  for (const name of [compact, compactCore, ...singles]) {
    const brand = BRAND_BY_NAME.get(name);
    if (brand !== undefined) brands.add(brand);
  }
  return {
    plain: plainText(text),
    compact,
    coreWords,
    descriptors: isOnlyDescriptors ? [] : descriptors,
    characters: [...characters],
    brands: [...brands],
    modelCodes: [...new Set([...characters].flatMap(({ modelCodes }) => modelCodes))],
  };
};

/** What else people call the characters of a product: "Lữ Bố" for "Lu Bu". */
export const otherNamesOf = (name: string, modelCode: string | null): string[] => {
  const byCode = CHARACTER_BY_CODE.get(compactText(modelCode ?? ''));
  const characters = new Set([...understandSearch(name).characters, ...(byCode ? [byCode] : [])]);
  return [...new Set([...characters].flatMap((found) => [found.name, found.vietnameseName, ...found.aliases]))];
};

/** A product matches with one of these codes, with one of these names, or with all of the words. */
export interface ISearchTerms {
  readonly modelCodes: readonly string[];
  readonly names: readonly string[];
  /** Each word in the spellings it may have; `null` when only the names count. */
  readonly words: readonly (readonly string[])[] | null;
}

export const searchTermsOf = (text: string): ISearchTerms => {
  const { characters, brands, modelCodes } = understandSearch(text);
  const typed = text
    .split(/[^\p{L}\p{N}-]+/u)
    .filter(Boolean)
    .slice(0, MAX_WORDS);
  const isKnown = characters.length > 0 || brands.length > 0;
  const words = isKnown ? typed.filter((word) => !isDescriptor(word)) : typed;
  return {
    modelCodes,
    names: [
      ...new Set(characters.flatMap(({ name, vietnameseName, aliases }) => [name, vietnameseName, ...aliases])),
    ].filter(Boolean),
    words: isKnown && !words.length ? null : words.map((word) => [...new Set([word, withoutAccents(word)])]),
  };
};
