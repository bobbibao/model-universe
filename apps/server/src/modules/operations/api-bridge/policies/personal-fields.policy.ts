/** As the OpenAPI document writes it, with only what matters here. */
export interface IAnswerSchema {
  readonly $ref?: string;
  readonly 'x-personal'?: boolean;
  readonly properties?: Readonly<Record<string, IAnswerSchema>>;
  readonly additionalProperties?: IAnswerSchema | boolean;
  readonly items?: IAnswerSchema;
  readonly anyOf?: readonly IAnswerSchema[];
  readonly oneOf?: readonly IAnswerSchema[];
  readonly allOf?: readonly IAnswerSchema[];
}

/** What stands in place of something personal. */
const HIDDEN = '[ẩn]';
/** A key that is not known before, such as the id of a customer. */
const ANY_KEY = '*';

const refName = (ref: string): string => ref.slice(ref.lastIndexOf('/') + 1);

/**
 * Where an answer holds something personal, such as `items.recipient.phone`; a list adds nothing to a path. The kinds of
 * an answer that has several count together: what is personal in one of them is hidden in all.
 */
export const personalPaths = (
  schema: IAnswerSchema,
  components: Readonly<Record<string, IAnswerSchema>>,
): ReadonlySet<string> => {
  const found = new Set<string>();
  const visit = (current: IAnswerSchema, path: readonly string[], within: readonly string[]): void => {
    if (current['x-personal']) {
      found.add(path.join('.'));
      return;
    }
    if (current.$ref !== undefined) {
      const name = refName(current.$ref);
      const target = components[name];
      if (target && !within.includes(name)) visit(target, path, [...within, name]);
    }
    for (const part of [current.items, ...(current.anyOf ?? []), ...(current.oneOf ?? []), ...(current.allOf ?? [])])
      if (part) visit(part, path, within);
    for (const [key, field] of Object.entries(current.properties ?? {})) visit(field, [...path, key], within);
    if (typeof current.additionalProperties === 'object')
      visit(current.additionalProperties, [...path, ANY_KEY], within);
  };
  visit(schema, [], []);
  return found;
};

/** The answer without what is personal; an empty field stays empty, because that tells something too. */
export const hidePersonal = (
  answer: unknown,
  paths: ReadonlySet<string>,
): { readonly answer: unknown; readonly isHidden: boolean } => {
  let isHidden = false;
  const visit = (value: unknown, path: readonly string[]): unknown => {
    if (value === null || value === undefined) return value;
    if (paths.has(path.join('.'))) {
      isHidden = true;
      return HIDDEN;
    }
    if (Array.isArray(value)) return value.map((item) => visit(item, path));
    if (typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, field]) => {
        const isUnknownKey = [...paths].some((known) => known.startsWith([...path, ANY_KEY].join('.')));
        return [key, visit(field, [...path, isUnknownKey ? ANY_KEY : key])];
      }),
    );
  };
  return { answer: visit(answer, []), isHidden };
};
