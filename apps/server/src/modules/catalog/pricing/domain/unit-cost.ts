import { ConflictError } from '#common/domain/errors.js';

/** What one unit costs the shop, approved by a second admin. */
export interface ICostProfile {
  readonly buyInVnd: number;
  readonly repairVnd: number;
  readonly packagingVnd: number;
  readonly handlingVnd: number;
  readonly shippingSubsidyVnd: number;
  readonly fixedFeeVnd: number;
  readonly expectedReturnVnd: number;
}

/** The latest receipt counts when it is higher than the buy-in of the profile, or when there is no profile. */
export const unitCostVnd = (importPriceVnd: number, profile: ICostProfile | undefined): number => {
  if (!profile) return importPriceVnd;
  const { buyInVnd, ...extras } = profile;
  return (
    Object.values(extras).reduce((sum: number, amountVnd: number) => sum + amountVnd, 0) +
    Math.max(buyInVnd, importPriceVnd)
  );
};

/** A version of the costs of a product. It is never edited: a newer approved version takes its place. */
export interface ICostProfileRecord extends ICostProfile {
  readonly id: number;
  readonly productId: number;
  readonly version: number;
  readonly status: 'APPROVED' | 'DRAFT' | 'RETIRED';
  readonly reason: string;
  readonly proposedByUserId: number;
  readonly approvedByUserId: number | null;
  readonly approvedAt: Date | null;
  readonly createdAt: Date;
}

export const assertMayApprove = ({ status, proposedByUserId }: ICostProfileRecord, userId: number): void => {
  if (status !== 'DRAFT') throw new ConflictError('Only a draft can be approved.', { reason: 'NOT_A_DRAFT' });
  if (proposedByUserId === userId)
    throw new ConflictError('Another admin has to approve what you proposed.', { reason: 'SEPARATE_APPROVER' });
};

/** Without its approved costs a product could fall back to lower ones, so only a newer approval replaces them. */
export const assertMayWithdraw = ({ status }: ICostProfileRecord): void => {
  if (status === 'APPROVED')
    throw new ConflictError('Approved costs are only replaced by approving a newer version.', {
      reason: 'APPROVED_RECORD',
    });
};
