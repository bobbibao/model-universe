import type { IGrantedAction } from '../../../domain/actions/planned-action.js';

export interface IGrantToSign {
  readonly approverUserId: number;
  readonly threadId: string;
  /** What was approved: an option of a proposal, or calls of the copilot. */
  readonly of: { readonly option_id: string } | { readonly tool_call_ids: readonly string[] };
  readonly actions: readonly IGrantedAction[];
}

export interface IGrantSigner {
  sign(grant: IGrantToSign): Promise<{ readonly token: string; readonly jti: string }>;
}

export const GRANT_SIGNER = Symbol('GRANT_SIGNER');
