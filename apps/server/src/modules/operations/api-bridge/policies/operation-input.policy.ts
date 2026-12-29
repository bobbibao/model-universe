import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';

export type OperationInput = Readonly<Record<string, unknown>>;

interface IShape {
  readonly id: string;
  readonly path: string;
  readonly parameters: readonly {
    readonly name: string;
    readonly in: 'path' | 'query';
    readonly isRequired: boolean;
  }[];
  readonly body: Readonly<Record<string, unknown>> | null;
  readonly files: string | null;
  readonly formFields: Readonly<Record<string, unknown>>;
}

/** Where an application gives the addresses of the files of a form. */
const LINKS = 'links';

/** One part of a path stays one part: with "." and ".." in it the address would be the one of another route. */
const partOfPath = (name: string, values: readonly unknown[]): string => {
  const text = values.join(',');
  if (/^\.{0,2}$/.test(text)) throw new InvalidRequestError(`${name} is no "${text}".`);
  return encodeURIComponent(text);
};

/** The names of the fields of a body, of each of its kinds. */
const fieldsOf = (schema: Readonly<Record<string, unknown>>): string[] => {
  const { properties, oneOf, anyOf } = schema as {
    readonly properties?: object;
    readonly oneOf?: readonly Record<string, unknown>[];
    readonly anyOf?: readonly Record<string, unknown>[];
  };
  return [...Object.keys(properties ?? {}), ...[...(oneOf ?? []), ...(anyOf ?? [])].flatMap(fieldsOf)];
};

/** An application gives all inputs in one object, by name. A name the route does not know is refused here. */
const assertNames = ({ id, parameters, body, files, formFields }: IShape, input: OperationInput): void => {
  const known = new Set([
    ...parameters.map(({ name }) => name),
    ...(body ? fieldsOf(body) : []),
    ...(files === null ? [] : [LINKS, ...Object.keys(formFields)]),
  ]);
  const unknown = Object.keys(input).filter((name) => !known.has(name));
  const missing = parameters.filter(({ name, isRequired }) => isRequired && input[name] === undefined);
  if (unknown.length || missing.length)
    throw new InvalidRequestError(
      [
        unknown.length ? `${id} does not know ${unknown.join(', ')}.` : '',
        missing.length ? `${id} needs ${missing.map(({ name }) => name).join(', ')}.` : '',
        `Its inputs: ${[...known].join(', ') || 'none'}.`,
      ]
        .filter(Boolean)
        .join(' '),
    );
};

const bodyOf = ({ parameters, body }: IShape, input: OperationInput): OperationInput | null => {
  if (!body) return null;
  const inPath = new Set(parameters.filter((parameter) => parameter.in === 'path').map(({ name }) => name));
  return Object.fromEntries(Object.entries(input).filter(([name]) => !inPath.has(name)));
};

/** The address and the body of the request. */
export const requestOf = (
  shape: IShape,
  input: OperationInput,
): { readonly address: string; readonly body: OperationInput | null } => {
  assertNames(shape, input);
  let address = shape.path;
  const query = new URLSearchParams();
  for (const { name, in: place } of shape.parameters) {
    const value = input[name];
    const values = (Array.isArray(value) ? value : [value]).filter((item) => item !== undefined && item !== null);
    if (place === 'path') address = address.replace(`{${name}}`, partOfPath(name, values));
    else for (const item of values) query.append(name, String(item));
  }
  return { address: query.size ? `${address}?${query.toString()}` : address, body: bodyOf(shape, input) };
};

/** What the route would say of the body, before anybody is asked to confirm it. */
export const assertBody = (shape: IShape, input: OperationInput): void => {
  assertNames(shape, input);
  if (!shape.body) return;
  const checked = z.fromJSONSchema(shape.body, { defaultTarget: 'openapi-3.0' }).safeParse(bodyOf(shape, input));
  if (!checked.success)
    throw new InvalidRequestError(
      `${shape.id} does not take that. ${checked.error.issues
        .map(({ path, message }) => `${path.join('.') || 'input'}: ${message}`)
        .join('; ')}`,
    );
};
