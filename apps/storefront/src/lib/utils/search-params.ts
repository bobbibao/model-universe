export type PageSearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** A parameter written twice counts once. */
export const firstOf = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** The id of a record; `null` for anything else somebody writes into the address. */
export const idParam = (value: string | string[] | undefined): number | null => {
  const id = Number(firstOf(value));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
