import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { renewal, REPLACED_OFFERS, standingOffers } from '../../../../domain/coupons/coupon-terms.policy.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../coupon-catalog.interface.js';
import { RenewStandingOffersCommand } from './renew-standing-offers.command.js';

@CommandHandler(RenewStandingOffersCommand)
export class RenewStandingOffersHandler implements ICommandHandler<RenewStandingOffersCommand> {
  constructor(@Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog) {}

  async execute(): Promise<void> {
    const now = new Date();
    const offers = standingOffers(now);
    for (const offer of offers)
      await this.coupons.addMissing(offer, offer.benefitType === 'freeship' ? REPLACED_OFFERS : []);
    await this.coupons.extend(
      offers.map(({ code }) => code),
      renewal(now),
    );
  }
}
