import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { SettleOrderCouponsCommand } from './settle-order-coupons.command.js';

@CommandHandler(SettleOrderCouponsCommand)
export class SettleOrderCouponsHandler implements ICommandHandler<SettleOrderCouponsCommand> {
  constructor(@Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository) {}

  async execute({ orderId }: SettleOrderCouponsCommand): Promise<void> {
    await this.coupons.settleOrder(orderId, new Date());
  }
}
