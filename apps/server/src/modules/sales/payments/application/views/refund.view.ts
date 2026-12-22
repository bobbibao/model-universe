import type { IRefundProps, Refund } from '../../domain/refund.js';

export type IRefundView = Omit<IRefundProps, 'requestKey' | 'requestDigest' | 'eventId'>;

/** Everything a reviewer needs, the receiving account included: for the finance desk only. */
export const toRefundView = ({ props }: Refund): IRefundView => ({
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
});
