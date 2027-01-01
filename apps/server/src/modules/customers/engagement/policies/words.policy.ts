/** Words nearly every product has. */
const COMMON_WORDS = new Set([
  ...['gundam', 'model', 'edition', 'mô', 'hình', 'kit', 'bandai', 'gunpla'],
  ...['the', 'and', 'for', 'with', 'ver'],
]);
const MAX_WORDS = 16;

export const normalized = (text: string | null): string =>
  (text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd');

/** The telling words of a name, a code or a search, with and without their accents. */
export const wordsOf = (text: string | null): string[] => {
  const isTelling = (word: string) => word.length >= 2 && !COMMON_WORDS.has(word);
  const words = (text ?? '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}/-]+/u)
    .map((word) => word.replaceAll(/^-+|-+$/g, ''))
    .filter(isTelling);
  return [...new Set([...words, ...words.map(normalized).filter(isTelling)])].slice(0, MAX_WORDS);
};
