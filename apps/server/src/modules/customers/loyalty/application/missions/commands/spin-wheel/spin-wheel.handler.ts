import { randomInt } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import {
  drawPrize,
  prizeCoupon,
  shopDate,
  spinReference,
  WHEEL_ROLLS,
} from '../../../../domain/missions/daily-games.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../../coupons/ports/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../../points/services/require-points-policy.js';
import { type SpinResult, SpinWheelCommand } from './spin-wheel.command.js';

@CommandHandler(SpinWheelCommand)
export class SpinWheelHandler implements ICommandHandler<SpinWheelCommand> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId }: SpinWheelCommand): Promise<SpinResult> {
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const now = new Date();
      const drawn = drawPrize(randomInt(WHEEL_ROLLS));
      const coupon = prizeCoupon(drawn, userId, now);
      const { index, label, prize } = drawn;
      const couponCode = coupon?.code ?? null;
      const date = shopDate(now);
      const isFirst = await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: spinReference(userId, now),
          kind: 'wheel',
          balanceDelta: prize.kind === 'points' ? prize.points : 0,
          lifetimeDelta: 0,
          usedDelta: 0,
          policyVersion: policy.version,
          reason: `Vòng quay may mắn: ${label}`,
          details: { date, prize, couponCode, index },
        },
        transaction,
      );
      if (!isFirst) throw new ConflictError('You used the spin of today.', { reason: 'WHEEL_DONE' });
      if (coupon) await this.coupons.addMemberCoupon(coupon, transaction);
      return { index, label, prize, couponCode };
    });
  }
}
