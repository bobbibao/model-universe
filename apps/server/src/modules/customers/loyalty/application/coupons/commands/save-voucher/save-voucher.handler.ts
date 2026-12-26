import { memberTier } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type ISavedVoucher, SaveVoucherCommand } from './save-voucher.command.js';

@CommandHandler(SaveVoucherCommand)
export class SaveVoucherHandler implements ICommandHandler<SaveVoucherCommand> {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId, couponId }: SaveVoucherCommand): Promise<ISavedVoucher> {
    return this.unitOfWork.run(async (transaction) => {
      const drop = await this.coupons.lockDrop(couponId, transaction);
      if (!drop) throw new NotFoundError('The code was not found.');
      const { coupon, ...supply } = drop;
      const hasClaimed = await this.coupons.hasClaimed(couponId, userId, transaction);
      const tier = memberTier(await this.ledger.lifetimePoints(userId, transaction));
      coupon.assertSavable(supply, { hasClaimed, tier }, new Date());
      await this.coupons.addClaim(couponId, userId, transaction);
      return { couponId, code: coupon.props.code };
    });
  }
}
