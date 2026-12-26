import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { assertEditable } from '../../../../domain/coupons/coupon-terms.policy.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { RemoveCouponCommand } from './remove-coupon.command.js';

@CommandHandler(RemoveCouponCommand)
export class RemoveCouponHandler implements ICommandHandler<RemoveCouponCommand> {
  constructor(
    @Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ couponId, staffUserId }: RemoveCouponCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const coupon = await this.coupons.lock(couponId, transaction);
      if (!coupon) throw new NotFoundError('The code was not found.');
      assertEditable(coupon);
      if (coupon.usageCount > 0 || (await this.coupons.hasIssuedFrom(couponId, transaction)))
        throw new ConflictError('The code is in use; stop it instead.', { reason: 'COUPON_IN_USE' });
      await this.coupons.remove(couponId, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.removeCoupon',
          entityType: 'coupon',
          entityId: couponId,
          details: { before: coupon },
        },
        transaction,
      );
    });
  }
}
