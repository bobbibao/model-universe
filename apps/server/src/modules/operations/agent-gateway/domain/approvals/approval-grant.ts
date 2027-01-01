/** What a person approved: these requests, exactly as they are, for a day. */
export interface IApprovalGrant {
  readonly jti: string;
  /** The user id of the person. */
  readonly sub: string;
  readonly actions: readonly {
    readonly action_id: string;
    readonly endpoint: string;
    readonly idempotency_key: string;
    readonly body_hash: string;
  }[];
}

export interface IGrantedRequest {
  readonly endpoint: string;
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly actionId: string | null;
}

/** Why the grant does not cover this request; `null` when it does. A key is applied once, so a grant is too. */
export const grantProblem = ({ actions }: IApprovalGrant, request: IGrantedRequest): string | null => {
  const action = actions.find(({ action_id: id }) => id === request.actionId);
  if (!action) return `action ${request.actionId ?? '(none)'} is not in the grant`;
  if (action.endpoint !== request.endpoint) return `grant covers ${action.endpoint}, not ${request.endpoint}`;
  if (action.idempotency_key !== request.idempotencyKey) return 'idempotency key differs from the approved one';
  if (action.body_hash !== request.requestHash) return 'body differs from the approved one';
  return null;
};
