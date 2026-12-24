export type PageSearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** A parameter written twice counts once. */
export const firstOf = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;
