import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { voucherExpiringEvent } from '#events/loyalty.events.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { AnnounceExpiringVouchersCommand } from './announce-expiring-vouchers.command.js';

const BATCH_SIZE = 500;

@CommandHandler(AnnounceExpiringVouchersCommand)
export class AnnounceExpiringVouchersHandler implements ICommandHandler<AnnounceExpiringVouchersCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute(): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const expiring = await this.coupons.takeExpiring(new Date(), BATCH_SIZE, transaction);
      const events = expiring.map(({ expiresAt, ...voucher }) =>
        voucherExpiringEvent.of({ ...voucher, expiresAt: expiresAt.toISOString() }),
      );
      if (events.length > 0) await this.events.publish(events, { transaction });
    });
  }
}
