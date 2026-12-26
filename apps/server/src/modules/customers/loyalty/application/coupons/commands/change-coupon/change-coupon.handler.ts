import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import {
  assertEditable,
  assertTerms,
  type ICouponRecord,
  settleTerms,
} from '../../../../domain/coupons/coupon-terms.policy.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { ChangeCouponCommand } from './change-coupon.command.js';

@CommandHandler(ChangeCouponCommand)
export class ChangeCouponHandler implements ICommandHandler<ChangeCouponCommand> {
  constructor(
    @Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ couponId, staffUserId, terms }: ChangeCouponCommand): Promise<ICouponRecord> {
    return this.unitOfWork.run(async (transaction) => {
      const before = await this.coupons.lock(couponId, transaction);
      if (!before) throw new NotFoundError('The code was not found.');
      assertEditable(before);
      const settled = settleTerms(terms);
      assertTerms(settled, before);
      const after = await this.coupons.change(couponId, settled, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.changeCoupon',
          entityType: 'coupon',
          entityId: couponId,
          details: { before, after },
        },
        transaction,
      );
      return after;
    });
  }
}
