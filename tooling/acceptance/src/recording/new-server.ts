import { type Method } from './api-client.ts';
import { businessAnswer } from './business-answer.ts';
import { INTENDED_DIFFERENCES } from './intended-differences.ts';
import { isObject } from './is-object.ts';
import { orderAnswer } from './order-answer.ts';
import { type IStep } from './step.interface.ts';

/** URLs that others call: the agent and the providers. They stay as they are, and so do the agent's answers. */
const CALLED_BY_OTHERS =
  /^\/api\/(?:agent\/v1|payments\/(?:payos\/webhook|bank\/confirmation)|shipping\/superai\/webhook)\b/;

/** Routes with a new name, as `<method> <path>`. */
const RENAMED: readonly (readonly [RegExp, string])[] = [
  [/^(GET \/api\/orders\/\d+)\/payment-status$/, '$1/payment'],
  [/^(POST \/api\/admin\/orders\/\d+)\/prepayment$/, '$1/prepayments'],
  [/^(POST \/api\/admin\/orders\/\d+)\/payment-status$/, '$1/payment/reconcile'],
];

/** Where the new server answers a request of today's shop. */
export const newServerPath = (method: Method, path: string): string => {
  if (CALLED_BY_OTHERS.test(path)) return path;
  const [route = '', query] = path.split('?');
  const renamed = RENAMED.reduce(
    (name, [pattern, replacement]) => name.replace(pattern, replacement),
    `${method} ${route}`,
  );
  const target = renamed.slice(method.length + 1).replace(/^\/api\//, '/api/v1/');
  return query === undefined ? target : `${target}?${query}`;
};

const CODES: Readonly<Record<number, string>> = {
  400: 'invalid_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  429: 'rate_limited',
  503: 'unavailable',
};
/** Names of today's shop that say no more than the status; the others are the `reason` of the new server. */
const SAY_NO_MORE = new Set(['AUTH_REQUIRED', 'FORBIDDEN', 'NOT_FOUND', 'SERVICE_UNAVAILABLE']);

/** Money that PostgreSQL gave today's shop as text is a number in the new server. */
const withWholeAmounts = (value: unknown, key = ''): unknown => {
  if (Array.isArray(value)) return value.map((item) => withWholeAmounts(item, key));
  if (isObject(value))
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, withWholeAmounts(item, name)]));
  return key.endsWith('Vnd') && typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;
};

/** The answer the new server owes for a recorded one. */
export const expectedOfNewServer = (recorded: IStep): IStep => {
  const { request, status, response } = recorded;
  if (CALLED_BY_OTHERS.test(request.replace(/^\w+ \w+ /, '')) && status < 400) return recorded;
  const intended = INTENDED_DIFFERENCES.find(
    ({ request: asked, today, appliesTo }) =>
      asked.test(request) && today === status && (appliesTo === undefined || appliesTo(response)),
  );
  const owed = intended?.newServer ?? status;
  if (owed >= 400) {
    // The agent's errors have the new shape already, with codes of their own.
    if (isObject(response) && 'error' in response) return recorded;
    const name = intended === undefined && isObject(response) ? response.errorCode : undefined;
    const reason = typeof name === 'string' && !SAY_NO_MORE.has(name) ? { reason: name } : {};
    return { ...recorded, status: owed, response: { code: CODES[owed], ...reason } };
  }
  return {
    ...recorded,
    status: owed,
    response: intended
      ? NOT_COMPARED
      : (orderAnswer(withWholeAmounts(businessAnswer(response)), request.includes(' /api/admin/')) ?? null),
  };
};

const NOT_COMPARED = '<not compared>';

/**
 * What the new server answered, as far as the recording has something to compare it with. Its error texts are English
 * and for developers; what people read is the client's translation of `reason`. A reason that today's shop does not
 * give is not a difference.
 */
export const answerOfNewServer = (sent: IStep, expected: IStep): IStep => {
  if (expected.response === NOT_COMPARED) return { ...sent, response: NOT_COMPARED };
  if (sent.status < 400 || !isObject(sent.response) || !isObject(expected.response) || 'error' in expected.response)
    return sent;
  const { code, reason } = sent.response;
  return { ...sent, response: 'reason' in expected.response ? { code, reason } : { code } };
};
