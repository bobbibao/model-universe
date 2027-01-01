import type { IApprovalGrant, IGrantedRequest } from '../../../domain/approvals/approval-grant.js';

export type GrantCheck = { readonly grant: IApprovalGrant } | { readonly problem: string };

/** Whether a person approved exactly this request, and not longer than a day ago. */
export interface IGrantVerifier {
  verify(token: string, request: IGrantedRequest): Promise<GrantCheck>;
}

export const GRANT_VERIFIER = Symbol('GRANT_VERIFIER');
