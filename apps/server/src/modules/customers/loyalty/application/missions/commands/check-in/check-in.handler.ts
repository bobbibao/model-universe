import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { checkInCoupon, checkInReward, nextCheckIn } from '../../../../domain/missions/daily-games.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../../coupons/ports/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../../points/services/require-points-policy.js';
import { CheckInCommand, type ICheckInResult } from './check-in.command.js';

@CommandHandler(CheckInCommand)
export class CheckInHandler implements ICommandHandler<CheckInCommand> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId }: CheckInCommand): Promise<ICheckInResult> {
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const now = new Date();
      const checkIn = nextCheckIn(await this.ledger.lastCheckIn(userId, transaction), now);
      if (!checkIn) throw new ConflictError('You checked in today already.', { reason: 'CHECKIN_DONE' });
      const { date, streak } = checkIn;
      const { day, points, isFreeShipping } = checkInReward(streak);
      await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: `checkin:${userId}:${date}`,
          kind: 'checkin',
          balanceDelta: points,
          lifetimeDelta: 0,
          usedDelta: 0,
          policyVersion: policy.version,
          reason: `Điểm danh ngày ${day}`,
          details: { date, day: streak },
        },
        transaction,
      );
      const coupon = isFreeShipping ? checkInCoupon(userId, now) : null;
      if (coupon) await this.coupons.addMemberCoupon(coupon, transaction);
      return { day, streak, points, couponCode: coupon?.code ?? null };
    });
  }
}
