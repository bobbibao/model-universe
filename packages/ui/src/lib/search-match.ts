import { normalizeSearchText } from './search-text';

/** How sure a match is: `0` as it is written or shortened, `1` with a slip of the finger. */
type Sureness = 0 | 1;

const wordsOf = (text: string): readonly string[] =>
  normalizeSearchText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * Whether the letters are the beginnings of these words, one after the other: `dh`, `dhang` and `donhang` are all
 * `đơn hàng`.
 */
const isShortFor = (letters: string, words: readonly string[], from: number): boolean => {
  if (letters === '') return true;
  const word = words[from];
  if (word === undefined) return false;
  for (let length = Math.min(word.length, letters.length); length > 0; length -= 1)
    if (word.startsWith(letters.slice(0, length)) && isShortFor(letters.slice(length), words, from + 1)) return true;
  return false;
};

/** How many letters are wrong, missing, too many or changed places; anything above `most` counts as too many. */
const slipsBetween = (one: string, other: string, most: number): number => {
  if (Math.abs(one.length - other.length) > most) return most + 1;
  let beforeLast: readonly number[] = [];
  let last: readonly number[] = Array.from({ length: other.length + 1 }, (_, index) => index);
  for (let row = 1; row <= one.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= other.length; column += 1) {
      const isSame = one[row - 1] === other[column - 1];
      const isSwapped =
        row > 1 && column > 1 && one[row - 1] === other[column - 2] && one[row - 2] === other[column - 1];
      current.push(
        Math.min(
          (last[column] ?? 0) + 1,
          (current[column - 1] ?? 0) + 1,
          (last[column - 1] ?? 0) + (isSame ? 0 : 1),
          isSwapped ? (beforeLast[column - 2] ?? 0) + 1 : Number.MAX_SAFE_INTEGER,
        ),
      );
    }
    beforeLast = last;
    last = current;
  }
  return last[other.length] ?? most + 1;
};

const SHORTEST_WITH_SLIP = 3;
const SHORTEST_WITH_TWO = 6;
/** `donhnag` is two words typed as one. */
const MOST_JOINED = 4;

const slipsAllowed = ({ length }: string): number =>
  length < SHORTEST_WITH_SLIP ? 0 : length < SHORTEST_WITH_TWO ? 1 : 2;

const hasSlip = (typed: string, words: readonly string[]): boolean => {
  const most = slipsAllowed(typed);
  if (most === 0) return false;
  return words.some((_, from) =>
    Array.from({ length: MOST_JOINED }, (__, more) => words.slice(from, from + more + 1).join('')).some((joined) =>
      // The end of the word may still be to come.
      [joined, joined.slice(0, typed.length)].some((target) => slipsBetween(typed, target, most) <= most),
    ),
  );
};

const matchWord = (typed: string, texts: readonly (readonly string[])[]): Sureness | null => {
  if (texts.some((words) => words.some((word, from) => word.includes(typed) || isShortFor(typed, words, from))))
    return 0;
  return texts.some((words) => hasSlip(typed, words)) ? 1 : null;
};

/** `null`: it is not what somebody looks for. Every word they typed has to be in one of the texts. */
const matchOf = (query: string, texts: readonly string[]): Sureness | null => {
  const phrase = normalizeSearchText(query);
  if (texts.some((text) => normalizeSearchText(text).includes(phrase))) return 0;
  const typed = wordsOf(query);
  const words = texts.map(wordsOf);
  const matches = typed.map((word) => matchWord(word, words));
  if (matches.length === 0 || matches.includes(null)) return null;
  return matches.includes(1) ? 1 : 0;
};

/**
 * What somebody in a hurry looks for: without Vietnamese signs, by the first letters of the words (`dh`), with words run
 * together, or with a slip of the finger. Slips count only when nothing fits without them. Everything for an empty text.
 */
export const findByText = <TItem>(
  items: readonly TItem[],
  query: string,
  textsOf: (item: TItem) => readonly string[],
): readonly TItem[] => {
  if (normalizeSearchText(query) === '') return items;
  const matched = items.map((item) => ({ item, sureness: matchOf(query, textsOf(item)) }));
  const wanted = matched.some(({ sureness }) => sureness === 0) ? 0 : 1;
  return matched.filter(({ sureness }) => sureness === wanted).map(({ item }) => item);
};
