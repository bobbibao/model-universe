import { listPriceVnd } from '@mu/domain';
import { vndText } from '#common/domain/vnd-text.js';
import { LABELS, WORDS } from './fact-labels.js';

type Input = Readonly<Record<string, unknown>>;

/** One line of a confirmation. */
export interface IFact {
  readonly label: string;
  readonly value: string;
}

/** They only hold the fields a person cares about. */
const WRAPPERS = /^(change|correction|value)$/;
/** They are for the machine: the shop compares them by itself. */
const TECHNICAL = /^(expected\w+|requestKey|id)$/;
/** Long enough for everything the shop takes from an application at a time; what is cut off is said. */
const MAX_ITEMS = 50;
const MAX_TEXT = 3000;

const valueText = (key: string, value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'có' : 'không';
  if (typeof value === 'number') return /vnd$/i.test(key) ? vndText(value) : String(value);
  const text = typeof value === 'string' ? (WORDS[value] ?? value) : JSON.stringify(value);
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
};
const isObject = (value: unknown): value is Input => typeof value === 'object' && value !== null;

const within = (key: string, label: string, fact: IFact): IFact =>
  WRAPPERS.test(key) ? fact : { ...fact, label: `${label}, ${fact.label}` };

/** `null` and what is not there say nothing. */
const factsOf = (key: string, label: string, value: unknown): IFact[] => {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    const shown = value.slice(0, MAX_ITEMS).map((item) =>
      isObject(item)
        ? askedFacts(item)
            .map((fact) => `${fact.label}: ${fact.value}`)
            .join(', ')
        : valueText(key, item),
    );
    const rest = value.length - shown.length;
    return shown.length ? [{ label, value: [...shown, ...(rest > 0 ? [`và ${rest} mục nữa`] : [])].join('; ') }] : [];
  }
  // Customers see R, which the shop works out of S.
  if (key === 'sellingPriceVnd' && typeof value === 'number')
    return [value, listPriceVnd(value)].map((amount, index) => ({
      label: index === 0 ? label : 'Giá niêm yết',
      value: vndText(amount),
    }));
  if (isObject(value)) return askedFacts(value).map((fact) => within(key, label, fact));
  return [{ label, value: valueText(key, value) }];
};

/** Everything a person asks for, so that nothing happens they did not read. */
export const askedFacts = (input: Input): IFact[] =>
  Object.entries(input).flatMap(([key, value]) => (TECHNICAL.test(key) ? [] : factsOf(key, LABELS[key] ?? key, value)));

/** Of how things are now only what we have a word for: an answer has hundreds of fields. */
export const knownFacts = (state: unknown): IFact[] => {
  if (!isObject(state) || Array.isArray(state)) return [];
  return Object.entries(state).flatMap(([key, value]) => {
    const label = LABELS[key];
    if (label === undefined || Array.isArray(value)) return [];
    if (!isObject(value)) return factsOf(key, label, value);
    return knownFacts(value).map((fact) => within(key, label, fact));
  });
};

export const hasLabel = (field: string): boolean => TECHNICAL.test(field) || field in LABELS;
