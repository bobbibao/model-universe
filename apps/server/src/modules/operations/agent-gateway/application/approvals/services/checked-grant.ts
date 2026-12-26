import { AgentRefusedError } from '../../../domain/actions/agent-refused.error.js';
import type { IApprovalGrant } from '../../../domain/approvals/approval-grant.js';
import type { GrantCheck } from '../ports/grant.verifier.interface.js';

/** The grant that was checked, `null` without one; throws for one that does not cover the request. */
export const grantOf = (check: GrantCheck | null): IApprovalGrant | null => {
  if (check === null) return null;
  if ('problem' in check) throw new AgentRefusedError('approval_required', check.problem, 'invalid_grant');
  return check.grant;
};
