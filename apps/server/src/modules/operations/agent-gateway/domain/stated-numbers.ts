/*
 * The amounts, percentages and numbers of days a text states, in one form, and whether the agent could have read them.
 * A model writes the sentences of an answer, but numbers come from code: also a sum it worked out itself is not known.
 */

type NumberKind = 'money' | 'percent' | 'days';

interface IStatedNumber {
  readonly kind: NumberKind;
  /** Whole VND, percent or days. */
  readonly value: number;
  /** As it was written. */
  readonly text: string;
}

export type KnownNumbers = Readonly<Record<NumberKind, ReadonlySet<number>>>;

const NUMBER = String.raw`\d{1,3}(?:[.,\u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?`;
/** Not the tail of a code, a date, a scale or a longer number. */
const START = String.raw`(?<![\p{L}\p{N}#/:]-?|\d[.,])`;
const END = String.raw`(?![\p{L}\p{N}])`;
const RANGE = String.raw`(?:(${NUMBER})\s?(?:-|–|—|~|đến|tới|to)\s?)?`;
const SCALE = 'tỷ|tỉ|triệu|tr|nghìn|ngàn|k|billion|million|thousand';
const CURRENCY = '₫|đồng|vnđ|vnd|đ|dong';

const FACTORS: Readonly<Record<string, number>> = {
  ...{ tỷ: 1e9, tỉ: 1e9, billion: 1e9, triệu: 1e6, tr: 1e6, million: 1e6 },
  ...{ nghìn: 1e3, ngàn: 1e3, k: 1e3, thousand: 1e3 },
};
const DAYS_IN: Readonly<Record<string, number>> = {
  ...{ ngày: 1, day: 1, days: 1, tuần: 7, week: 7, weeks: 7, tháng: 30, month: 30, months: 30 },
};
/** Without "một ngày" and "one day", which mostly count nothing. */
const WORDS: Readonly<Record<string, number>> = {
  ...{ hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10, 'mười lăm': 15, 'ba mươi': 30 },
  ...{ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fourteen: 14, thirty: 30 },
};

const patternOf = (source: string): RegExp => new RegExp(source, 'giu');
/** `1tr5` and `1 triệu 500 nghìn`. */
const MIXED = patternOf(
  String.raw`${START}(\d+)(?:(?:tr|triệu)(\d{1,3})|\s?(?:tr|triệu)\s(\d{1,3})\s?(?:k|nghìn|ngàn))${END}`,
);
const SCALED = patternOf(String.raw`${START}${RANGE}(${NUMBER})\s?(${SCALE})${END}`);
const WITH_CURRENCY = patternOf(String.raw`${START}${RANGE}(${NUMBER})\s?(?:${CURRENCY})(?![\p{L}\p{N}])`);
/** An amount without its unit. A phone number starts with 0; points and pieces are no money. */
const BARE = patternOf(
  String.raw`${START}([1-9]\d{0,2}(?:[.,]\d{3})+|[1-9]\d{4,})(?![.,]?\d|\s?(?:điểm|points?|lượt|sản phẩm|mẫu|kits?)${END}|[\p{L}/])`,
);
const PERCENT = patternOf(String.raw`${START}${RANGE}(${NUMBER})\s?(?:%|phần trăm${END}|percent${END})`);
/** "tháng 12" after a number is a date. */
const PERIOD = patternOf(
  String.raw`${START}${RANGE}(${NUMBER})[\s-]?(?:business |working )?(ngày|tuần|tháng(?!\s\d)|days?|weeks?|months?)${END}`,
);
const PERIOD_IN_WORDS = patternOf(
  String.raw`(?<![\p{L}\p{N}])(${Object.keys(WORDS)
    .toSorted((a, b) => b.length - a.length)
    .join('|')})\s(ngày|tuần|days|weeks)${END}`,
);

/** `1.500.000`, `1,5` and `1,500,000`. Before "triệu" a single group is a fraction: 1.234 triệu. */
const valueOf = (written: string, isOfMillions = false): number => {
  const plain = written.replaceAll(/[\u00a0\u202f]/g, '.');
  const groups = plain.match(/[.,]\d{3}(?!\d)/g)?.length ?? 0;
  const isGrouped = groups > 1 || (groups === 1 && !isOfMillions);
  if (!isGrouped) return Number(plain.replace(',', '.'));
  const [, whole = '', fraction = ''] = /^(\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/.exec(plain) ?? [];
  return Number(`${whole.replaceAll(/[.,]/g, '')}.${fraction || '0'}`);
};

const statedIn = (written: string): IStatedNumber[] => {
  // Stars and lines of Markdown can stand between a number and its unit.
  let text = written.normalize('NFC').replaceAll(/[*_`]/g, '');
  const found: IStatedNumber[] = [];
  const take = (
    pattern: RegExp,
    kind: NumberKind,
    read: (groups: readonly (string | undefined)[]) => readonly number[],
  ): void => {
    text = text.replaceAll(pattern, (match: string, ...rest: (string | number | undefined)[]) => {
      const groups = rest.map((group) => (typeof group === 'string' ? group : undefined));
      for (const value of read(groups)) found.push({ kind, value, text: match.trim() });
      // Nothing is read twice.
      return ' '.repeat(match.length);
    });
  };
  /** Both ends of a range have the unit of the second. */
  const both = (from: string | undefined, to = '', factor = 1): number[] =>
    [from, to].flatMap((part) =>
      part === undefined ? [] : [Math.round(valueOf(part, factor >= 1e6) * factor * 100) / 100],
    );

  take(MIXED, 'money', ([millions = '', tail, thousands]) => [
    Number(millions) * 1e6 + (thousands ? Number(thousands) * 1e3 : Number(`0.${tail ?? '0'}`) * 1e6),
  ]);
  take(SCALED, 'money', ([from, to, scale = '']) => both(from, to, FACTORS[scale.toLowerCase()]));
  take(WITH_CURRENCY, 'money', ([from, to]) => both(from, to));
  take(PERCENT, 'percent', ([from, to]) => both(from, to));
  take(PERIOD, 'days', ([from, to, unit = '']) => {
    const days = DAYS_IN[unit.toLowerCase()] ?? 1;
    return both(from, to).map((count) => count * days);
  });
  take(PERIOD_IN_WORDS, 'days', ([word = '', unit = '']) => [
    (WORDS[word.toLowerCase()] ?? 0) * (DAYS_IN[unit.toLowerCase()] ?? 1),
  ]);
  take(BARE, 'money', ([amount = '']) => (valueOf(amount) >= 10_000 ? [valueOf(amount)] : []));
  return found;
};

/** What a number of the shop is, by the name of its field; most are amounts, and a count among them does no harm. */
const kindOf = (name: string): { readonly kind: NumberKind; readonly factor: number } => {
  if (/percent|pct/i.test(name)) return { kind: 'percent', factor: 1 };
  if (/bps$/i.test(name)) return { kind: 'percent', factor: 0.01 };
  if (/days?$/i.test(name)) return { kind: 'days', factor: 1 };
  if (/hours?$/i.test(name)) return { kind: 'days', factor: 1 / 24 };
  return { kind: 'money', factor: 1 };
};

/**
 * Every number the agent got: `shop` as the server read it, `said` as the customer wrote it. People leave out the unit
 * of a budget, so "tầm 500" is also 500.000 đ.
 */
export const knownNumbersOf = (shop: unknown, said: readonly string[]): KnownNumbers => {
  const known = { money: new Set<number>(), percent: new Set<number>(), days: new Set<number>() };
  const read = (text: string): void => {
    for (const { kind, value } of statedIn(text)) known[kind].add(value);
  };
  const walk = (value: unknown, name: string): void => {
    if (typeof value === 'number') {
      const { kind, factor } = kindOf(name);
      known[kind].add(value * factor);
    } else if (typeof value === 'string') read(value);
    else if (Array.isArray(value)) for (const item of value) walk(item, name);
    else if (typeof value === 'object' && value !== null)
      for (const [key, item] of Object.entries(value)) walk(item, key);
  };
  walk(shop, '');
  for (const text of said) {
    read(text);
    for (const [bare] of text.matchAll(/(?<![\d.,])\d{1,3}(?:[.,]\d)?(?![\d.,])/g)) {
      const value = valueOf(bare);
      known.money.add(value * 1e3).add(value * 1e6);
    }
  }
  return known;
};

/** The numbers of a text that nobody read, as they were written. */
export const unknownNumbersIn = (text: string, known: KnownNumbers): string[] => [
  ...new Set(statedIn(text).flatMap(({ kind, value, text: number }) => (known[kind].has(value) ? [] : [number]))),
];

/** Behind the end of the first sentence or line; -1 while it goes on. */
export const sentenceEnd = (text: string): number => {
  const end = /\n+|(?<!\p{N})[.!?…]+(?=\s)|(?<=\p{N})[.!?…]+(?=\s+\p{Lu})/u.exec(text);
  return end ? end.index + end[0].length : -1;
};

/** The text without the sentences that state such a number. */
export const withoutUnknownNumbers = (text: string, known: KnownNumbers): string => {
  const kept: string[] = [];
  for (let rest = text; rest !== '';) {
    const end = sentenceEnd(rest);
    const sentence = end < 0 ? rest : rest.slice(0, end);
    if (unknownNumbersIn(sentence, known).length === 0) kept.push(sentence);
    // The line goes on after a sentence that is left out.
    else if (sentence.endsWith('\n')) kept.push('\n');
    rest = rest.slice(sentence.length);
  }
  return kept
    .join('')
    .replaceAll(/\n{3,}/g, '\n\n')
    .trim();
};
