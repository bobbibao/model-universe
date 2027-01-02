interface IFact {
  readonly label: string;
  readonly value: string;
  readonly isLink: boolean;
}

export interface IAlertText {
  /** What the server writes as `Khách: An`. */
  readonly facts: readonly IFact[];
  /** What it lists with a dot in front. */
  readonly points: readonly string[];
  /** Whole sentences. */
  readonly notes: readonly string[];
}

const FACT = /^([^:•]{1,40}): (.+)$/;
const SEPARATOR = ' · ';
const POINT = '• ';
/** Only the server writes this line; a customer's own words never become a link. */
const TRACKING = 'Theo dõi';

const factOf = (text: string): IFact | undefined => {
  const [, label, value] = FACT.exec(text) ?? [];
  if (label === undefined || value === undefined) return undefined;
  return { label, value, isLink: label === TRACKING && /^https:\/\/\S+$/.test(value) };
};

/** One line can hold two facts: `Hãng tính: 500 g · Kế hoạch: 400 g`. */
const factsIn = (line: string): readonly IFact[] => {
  const parts = line.split(SEPARATOR).map(factOf);
  if (parts.every((part) => part !== undefined)) return parts;
  const whole = factOf(line);
  return whole ? [whole] : [];
};

/** The lines of an alert, sorted so that a page can set them side by side instead of one below the other. */
export const alertTextOf = (content: string): IAlertText => {
  const lines = content.split('\n').filter((line) => line.trim() !== '');
  const rows = lines.map((line) => ({ line, facts: line.startsWith(POINT) ? [] : factsIn(line) }));
  return {
    facts: rows.flatMap(({ facts }) => facts),
    points: lines.filter((line) => line.startsWith(POINT)).map((line) => line.slice(POINT.length)),
    notes: rows.filter(({ line, facts }) => facts.length === 0 && !line.startsWith(POINT)).map(({ line }) => line),
  };
};

/** How wide a fact stands among the others. */
export const factWidth = ({ value, isLink }: IFact): string => {
  const length = isLink ? 0 : value.length;
  if (length > 64) return 'col-span-full';
  return length > 24 ? 'col-span-2' : '';
};
