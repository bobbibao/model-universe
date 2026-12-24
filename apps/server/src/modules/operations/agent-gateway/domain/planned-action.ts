import { InvalidRequestError } from '#common/domain/errors.js';
import { requestHash } from './request-hash.js';

type Body = Readonly<Record<string, unknown>>;

/** A request the agent wants to send once a person agrees. */
export interface IPlannedAction {
  readonly actionId: string;
  readonly endpoint: string;
  readonly body: Body;
  readonly idempotencyKey: string;
  /** The only fields of the body a person may change. */
  readonly editableFields: readonly string[];
}

const kindOf = (value: unknown): string => (Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value);

/** The agent holds an edited body against the same rule, so both have to compute the same hash. */
const isSameKind = (value: unknown, original: unknown): boolean =>
  kindOf(value) === kindOf(original) || (original === undefined && ['number', 'string'].includes(kindOf(value)));

/** Each field goes to every action that lets a person edit it, exactly as the agent applies it. */
export const applyEdits = (actions: readonly IPlannedAction[], edits: Body): IPlannedAction[] => {
  const editable = new Set(actions.flatMap(({ editableFields }) => editableFields));
  const refused = Object.keys(edits).filter((field) => !editable.has(field));
  if (refused.length > 0)
    throw new InvalidRequestError(`These fields must not be edited: ${refused.join(', ')}.`, {
      reason: 'FIELD_NOT_EDITABLE',
    });
  return actions.map((action) => {
    const changes = Object.entries(edits).filter(([field]) => action.editableFields.includes(field));
    for (const [field, value] of changes)
      if (!isSameKind(value, action.body[field]))
        throw new InvalidRequestError(`The value of ${field} is not valid.`, { reason: 'EDIT_NOT_VALID' });
    return { ...action, body: { ...action.body, ...Object.fromEntries(changes) } };
  });
};

export interface IGrantedAction {
  readonly action_id: string;
  readonly endpoint: string;
  readonly idempotency_key: string;
  readonly body_hash: string;
}

/** What a grant says of an action: this request to the letter. */
export const toGranted = ({ actionId, endpoint, idempotencyKey, body }: IPlannedAction): IGrantedAction => ({
  action_id: actionId,
  endpoint,
  idempotency_key: idempotencyKey,
  body_hash: requestHash(endpoint, body),
});
