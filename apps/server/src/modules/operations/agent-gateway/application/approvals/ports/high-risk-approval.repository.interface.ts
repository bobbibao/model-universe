export interface IHighRiskApproval {
  readonly threadId: string;
  readonly optionId: string;
  /** Of the exact requests: another proposal starts again with nobody. */
  readonly actionsHash: string;
}

/** Who agreed to a proposal that needs two admins. */
export interface IHighRiskApprovalRepository {
  isApprovedByAnother(approval: IHighRiskApproval, userId: number): Promise<boolean>;
  add(approval: IHighRiskApproval, userId: number): Promise<void>;
}

export const HIGH_RISK_APPROVAL_REPOSITORY = Symbol('HIGH_RISK_APPROVAL_REPOSITORY');
