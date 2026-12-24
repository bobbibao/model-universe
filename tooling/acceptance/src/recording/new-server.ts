import { businessAnswer } from './business-answer.ts';
import { differences } from './differences.ts';
import { INTENDED_DIFFERENCES } from './intended-differences.ts';
import { isObject } from './is-object.ts';
import { CALLED_BY_OTHERS } from './new-server-routes.ts';
import { compareSharedValues } from './shared-values.ts';
import { type IStep } from './step.interface.ts';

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

/** Routes whose answer is one part of today's. */
const PARTS: readonly (readonly [RegExp, string])[] = [[/ GET \/api\/orders\/<id>\/tracking$/, 'shipments']];

const recordedAnswer = ({ request, response }: IStep): unknown => {
  const answer = businessAnswer(response) ?? null;
  const part = PARTS.find(([asked]) => asked.test(request))?.[1];
  return part !== undefined && isObject(answer) ? answer[part] : answer;
};

/** Success of the new server says 201 for a record that a request adds, where today's shop often says 200. */
const isSuccess = (status: number): boolean => status >= 200 && status < 300;

/**
 * Every way in which an answer of the new server disagrees with the recording. A refusal has the same status and the
 * same `reason`, where today's shop gives one; its text is English and for developers. A success agrees in every value
 * that both servers name.
 */
export const compareWithNewServer = (recorded: IStep, sent: IStep): readonly string[] => {
  const { request, status, response } = recorded;
  const isCalledByOthers = CALLED_BY_OTHERS.test(request.replace(/^\w+ \w+ /, ''));
  // The agent's errors have the new shape already, with codes of their own.
  if (isCalledByOthers && (status < 400 || (isObject(response) && 'error' in response)))
    return differences({ status, response }, { status: sent.status, response: sent.response });

  const intended = INTENDED_DIFFERENCES.find(
    ({ request: asked, today, appliesTo }) =>
      asked.test(request) && (today === undefined || today === status) && (appliesTo?.(response) ?? true),
  );
  const owed = intended?.newServer ?? status;
  if (owed === 'any') return [];
  if (owed >= 400) {
    const name = intended === undefined && isObject(response) ? response.errorCode : undefined;
    const reason = typeof name === 'string' && !SAY_NO_MORE.has(name) ? name : undefined;
    const answer = isObject(sent.response) ? sent.response : {};
    // A field that is missing or of the wrong kind: `details` says which, so there is no `reason`.
    if (owed === 400 && sent.status === 400 && Array.isArray(answer.details)) return [];
    return differences(
      { status: owed, code: CODES[owed], ...(reason !== undefined && { reason }) },
      { status: sent.status, code: answer.code, ...(reason !== undefined && { reason: answer.reason }) },
    );
  }
  if (!isSuccess(sent.status) && sent.status !== owed)
    return [...differences({ status: owed }, { status: sent.status }), `it says ${JSON.stringify(sent.response)}`];
  if (intended) return [];
  const expected = recordedAnswer(recorded);
  const { compared, differences: found } = compareSharedValues(expected, sent.response);
  return compared === 0 && expected !== null ? ['the two answers have no value in common'] : found;
};
