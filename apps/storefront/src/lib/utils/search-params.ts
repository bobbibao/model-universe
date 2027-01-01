export type PageSearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** A parameter written twice counts once. */
export const firstOf = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** The id of a record; `null` for anything else somebody writes into the address. */
export const idParam = (value: string | string[] | undefined): number | null => {
  const id = Number(firstOf(value));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const MAX_CHOICES = 50;
const MAX_TEXT = 200;
const MAX_INTEGER = 2_147_483_647;
const MAX_PAGE = 100_000;

/** Reads the filters of a list leniently: a value nobody can choose is left out. */
export const readChoices = (params: PageSearchParams) => {
  const listOf = (name: string): string[] => {
    const values = [params[name] ?? []].flat().map((value) => value.trim().slice(0, MAX_TEXT));
    return [...new Set(values.filter(Boolean))].slice(0, MAX_CHOICES);
  };
  const textOf = (name: string): string => listOf(name)[0] ?? '';
  const integerOf = (text: string, min: number): number | undefined => {
    const value = Number(text);
    return text !== '' && Number.isInteger(value) && value >= min && value <= MAX_INTEGER ? value : undefined;
  };
  const minPrice = integerOf(textOf('minPrice'), 0);
  const maxPrice = integerOf(textOf('maxPrice'), 0);
  return {
    listOf,
    textOf,
    integerOf,
    minPrice,
    maxPrice: maxPrice === undefined ? undefined : Math.max(minPrice ?? 0, maxPrice),
    page: Math.min(integerOf(textOf('page'), 1) ?? 1, MAX_PAGE),
  };
};

type QueryValue = boolean | number | string;

/** In the order given; what is empty, `false` or left out does not show. */
export const toQueryString = (
  values: Readonly<Record<string, QueryValue | readonly QueryValue[] | undefined>>,
): string => {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values))
    for (const one of [value ?? []].flat()) if (one !== '' && one !== false) query.append(name, String(one));
  return query.toString();
};
