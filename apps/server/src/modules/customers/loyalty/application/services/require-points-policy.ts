import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import type { IPointsPolicyRecord, IPurchaseRecords } from '../ports/purchase-records.interface.js';

export const policyMissing = (): ConflictError =>
  new ConflictError('An approved loyalty policy is required first.', { reason: 'POLICY_APPROVAL_REQUIRED' });

/** Nobody spends or corrects points before the owner approved the rules. */
export const requirePointsPolicy = async (
  records: IPurchaseRecords,
  transaction: ITransaction,
): Promise<IPointsPolicyRecord> => {
  const policy = await records.findPointsPolicy(transaction);
  if (!policy) throw policyMissing();
  return policy;
};
