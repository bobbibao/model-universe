import type { IRefundProps, Refund } from '../../domain/refund.entity.js';

export interface IRefundView extends Omit<IRefundProps, 'requestKey' | 'requestDigest' | 'eventId' | 'autoApproval'> {
  /** The policy approved it, so nobody else had to. */
  readonly isAutomatic: boolean;
}

/** Everything a reviewer needs, the receiving account included: for the finance desk only. */
export const toRefundView = ({ props, isAutomatic }: Refund): IRefundView => ({
  id: props.id,
  version: props.version,
  purpose: props.purpose,
  entityId: props.entityId,
  amountVnd: props.amountVnd,
  status: props.status,
  reason: props.reason,
  account: props.account,
  accountHash: props.accountHash,
  requestedByUserId: props.requestedByUserId,
  approvedByUserId: props.approvedByUserId,
  externalReference: props.externalReference,
  createdAt: props.createdAt,
  completedAt: props.completedAt,
  history: props.history,
  paidFrom: props.paidFrom,
  payout: props.payout,
  isAutomatic,
});
