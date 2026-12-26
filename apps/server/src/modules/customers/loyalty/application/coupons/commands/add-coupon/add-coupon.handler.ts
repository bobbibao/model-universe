import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { assertTerms, type ICouponRecord, settleTerms } from '../../../../domain/coupons/coupon-terms.policy.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { AddCouponCommand } from './add-coupon.command.js';

@CommandHandler(AddCouponCommand)
export class AddCouponHandler implements ICommandHandler<AddCouponCommand> {
  constructor(
    @Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ staffUserId, terms }: AddCouponCommand): Promise<ICouponRecord> {
    const settled = settleTerms(terms);
    assertTerms(settled);
    return this.unitOfWork.run(async (transaction) => {
      const coupon = await this.coupons.add(settled, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.addCoupon',
          entityType: 'coupon',
          entityId: coupon.id,
          details: { after: settled },
        },
        transaction,
      );
      return coupon;
    });
  }
}
