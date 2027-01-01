import { WHEEL_SPIN_COST_POINTS } from '@mu/domain';
import { randomInt } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { shopDate } from '../../../../domain/points/daily-games.policy.js';
import { drawPrize, prizeCoupon, rollsOf, spinReference } from '../../../../domain/points/wheel.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../../coupons/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../purchase-records.interface.js';
import { requirePointsPolicy } from '../../require-points-policy.js';
import { type IWheelRepository, WHEEL_REPOSITORY } from '../../wheel.repository.interface.js';
import { type ISpinResult, SpinWheelCommand } from './spin-wheel.command.js';

@CommandHandler(SpinWheelCommand)
export class SpinWheelHandler implements ICommandHandler<SpinWheelCommand> {
  constructor(
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(WHEEL_REPOSITORY) private readonly wheel: IWheelRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId }: SpinWheelCommand): Promise<ISpinResult> {
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const prizes = (await this.wheel.list(transaction)).filter(({ isActive }) => isActive);
      if (prizes.length === 0) throw new ConflictError('The wheel has no prizes now.', { reason: 'WHEEL_CLOSED' });
      const now = new Date();
      const reference = spinReference(userId, now);
      if (await this.ledger.find(reference, transaction))
        throw new ConflictError('You used the spin of today.', { reason: 'WHEEL_DONE' });
      if ((await this.ledger.availablePoints(userId, transaction)) < WHEEL_SPIN_COST_POINTS)
        throw new ConflictError('Not enough points.', { reason: 'NOT_ENOUGH_POINTS' });

      // Record spending separately so prize statistics still show the full amount won.
      const isCharged = await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: `${reference}:cost`,
          kind: 'redeem',
          balanceDelta: -WHEEL_SPIN_COST_POINTS,
          lifetimeDelta: 0,
          usedDelta: WHEEL_SPIN_COST_POINTS,
          policyVersion: policy.version,
          reason: 'Đổi điểm lấy lượt quay may mắn',
          details: { spinReference: reference },
        },
        transaction,
      );
      if (!isCharged) throw new ConflictError('You used the spin of today.', { reason: 'WHEEL_DONE' });
      const drawn = drawPrize(prizes, randomInt(rollsOf(prizes)));
      const coupon = prizeCoupon(drawn, userId, now);
      const { id: prizeId, label, prize } = drawn;
      const couponCode = coupon?.code ?? null;
      const date = shopDate(now);
      const isFirst = await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: reference,
          kind: 'wheel',
          balanceDelta: prize.kind === 'points' ? prize.points : 0,
          lifetimeDelta: 0,
          usedDelta: 0,
          policyVersion: policy.version,
          reason: `Vòng quay may mắn: ${label}`,
          details: { date, prize, couponCode, prizeId },
        },
        transaction,
      );
      if (!isFirst) throw new ConflictError('You used the spin of today.', { reason: 'WHEEL_DONE' });
      if (coupon) await this.coupons.addMemberCoupon(coupon, transaction);
      return { prizeId, label, prize, couponCode };
    });
  }
}
