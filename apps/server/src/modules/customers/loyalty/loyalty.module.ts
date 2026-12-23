import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { PricingModule } from '../../catalog/pricing/index.js';
import { CreditMaturedOrdersHandler } from './application/commands/credit-matured-orders/credit-matured-orders.handler.js';
import { CreditOrderPointsHandler } from './application/commands/credit-order-points/credit-order-points.handler.js';
import { RewardProfileHandler } from './application/commands/reward-profile/reward-profile.handler.js';
import { RewardReviewHandler } from './application/commands/reward-review/reward-review.handler.js';
import { SettleOrderCouponsHandler } from './application/commands/settle-order-coupons/settle-order-coupons.handler.js';
import { CreditPointsOnOrderCompletedHandler } from './application/event-handlers/credit-points-on-order-completed.handler.js';
import { RecountPointsOnRefundCompletedHandler } from './application/event-handlers/recount-points-on-refund-completed.handler.js';
import { RewardProfileOnProfileCompletedHandler } from './application/event-handlers/reward-profile-on-profile-completed.handler.js';
import { SettleCouponsOnOrderCompletedHandler } from './application/event-handlers/settle-coupons-on-order-completed.handler.js';
import { COUPON_REPOSITORY } from './application/ports/coupon.repository.interface.js';
import { POINT_LEDGER } from './application/ports/point-ledger.interface.js';
import { PURCHASE_RECORDS } from './application/ports/purchase-records.interface.js';
import { SHOP_RECORDS } from './application/ports/shop-records.interface.js';
import { BenefitCalculator } from './application/services/benefit.calculator.js';
import { PointRecorder } from './application/services/point.recorder.js';
import { CouponModel } from './infrastructure/persistence/coupon.model.js';
import { LoyaltyLedgerModel } from './infrastructure/persistence/loyalty-ledger.model.js';
import { SequelizeCouponRepository } from './infrastructure/persistence/sequelize-coupon.repository.js';
import { SequelizePointLedger } from './infrastructure/persistence/sequelize-point.ledger.js';
import { SequelizePurchaseRecords } from './infrastructure/persistence/sequelize-purchase.records.js';
import { SequelizeShopRecords } from './infrastructure/persistence/sequelize-shop.records.js';
import { VoucherClaimModel } from './infrastructure/persistence/voucher-claim.model.js';
import { LoyaltyFacade } from './loyalty.facade.js';

@Module({
  imports: [
    CqrsModule,
    PricingModule,
    SequelizeModule.forFeature([CouponModel, VoucherClaimModel, LoyaltyLedgerModel]),
  ],
  providers: [
    { provide: COUPON_REPOSITORY, useClass: SequelizeCouponRepository },
    { provide: POINT_LEDGER, useClass: SequelizePointLedger },
    { provide: SHOP_RECORDS, useClass: SequelizeShopRecords },
    { provide: PURCHASE_RECORDS, useClass: SequelizePurchaseRecords },
    BenefitCalculator,
    PointRecorder,
    CreditOrderPointsHandler,
    CreditMaturedOrdersHandler,
    RewardReviewHandler,
    RewardProfileHandler,
    SettleOrderCouponsHandler,
    SettleCouponsOnOrderCompletedHandler,
    CreditPointsOnOrderCompletedHandler,
    RecountPointsOnRefundCompletedHandler,
    RewardProfileOnProfileCompletedHandler,
    LoyaltyFacade,
  ],
  exports: [LoyaltyFacade],
})
export class LoyaltyModule {}
