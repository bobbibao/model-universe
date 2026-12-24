import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { IdentityModule } from '../identity/index.js';
import { PoliciesModule } from '../../operations/policies/index.js';
import { SubmitClaimHandler } from './application/commands/submit-claim/submit-claim.handler.js';
import { ReviewClaimHandler } from './application/commands/review-claim/review-claim.handler.js';
import { GetClaimHandler } from './application/queries/get-claim/get-claim.handler.js';
import { CLAIM_REPOSITORY } from './application/ports/claim.repository.interface.js';
import { LoyaltyClaimModel } from './infrastructure/persistence/loyalty-claim.model.js';
import { SequelizeClaimRepository } from './infrastructure/persistence/sequelize-claim.repository.js';
import { ClaimsController } from './presentation/customer/claims.controller.js';
import { AdminClaimsController } from './presentation/admin/admin-claims.controller.js';
import { CheckInHandler } from './application/commands/check-in/check-in.handler.js';
import { SpinWheelHandler } from './application/commands/spin-wheel/spin-wheel.handler.js';
import { ClaimMissionHandler } from './application/commands/claim-mission/claim-mission.handler.js';
import { SaveVoucherHandler } from './application/commands/save-voucher/save-voucher.handler.js';
import { GetRecentRewardsHandler } from './application/queries/get-recent-rewards/get-recent-rewards.handler.js';
import { MISSION_RECORDS } from './application/ports/mission-records.interface.js';
import { SequelizeMissionRecords } from './infrastructure/persistence/sequelize-mission.records.js';
import { PromotionsController } from './presentation/customer/promotions.controller.js';
import { AddCouponHandler } from './application/commands/add-coupon/add-coupon.handler.js';
import { ChangeCouponHandler } from './application/commands/change-coupon/change-coupon.handler.js';
import { RemoveCouponHandler } from './application/commands/remove-coupon/remove-coupon.handler.js';
import { AnnounceExpiringVouchersHandler } from './application/commands/announce-expiring-vouchers/announce-expiring-vouchers.handler.js';
import { RenewStandingOffersHandler } from './application/commands/renew-standing-offers/renew-standing-offers.handler.js';
import { ListCouponsHandler } from './application/queries/list-coupons/list-coupons.handler.js';
import { PreviewCouponHandler } from './application/queries/preview-coupon/preview-coupon.handler.js';
import { COUPON_CATALOG } from './application/ports/coupon-catalog.interface.js';
import { SequelizeCouponCatalog } from './infrastructure/persistence/sequelize-coupon.catalog.js';
import { AdminCouponsController } from './presentation/admin/admin-coupons.controller.js';
import { CouponsController } from './presentation/customer/coupons.controller.js';
import { IssueMemberCodeHandler } from './application/commands/issue-member-code/issue-member-code.handler.js';
import { GetWalletHandler } from './application/queries/get-wallet/get-wallet.handler.js';
import { CompareVouchersHandler } from './application/queries/compare-vouchers/compare-vouchers.handler.js';
import { VoucherPresenter } from './application/services/voucher.presenter.js';
import { VouchersController } from './presentation/customer/vouchers.controller.js';
import { StartSaleCampaignHandler } from './application/commands/start-sale-campaign/start-sale-campaign.handler.js';
import { CancelSaleCampaignHandler } from './application/commands/cancel-sale-campaign/cancel-sale-campaign.handler.js';
import { SaveWeeklySaleRuleHandler } from './application/commands/save-weekly-sale-rule/save-weekly-sale-rule.handler.js';
import { RunWeeklySaleHandler } from './application/commands/run-weekly-sale/run-weekly-sale.handler.js';
import { GetSaleCampaignsHandler } from './application/queries/get-sale-campaigns/get-sale-campaigns.handler.js';
import { ListSaleCandidatesHandler } from './application/queries/list-sale-candidates/list-sale-candidates.handler.js';
import { ListSaleEventsHandler } from './application/queries/list-sale-events/list-sale-events.handler.js';
import { GetSaleEventHandler } from './application/queries/get-sale-event/get-sale-event.handler.js';
import { SaleGoodsReader } from './application/services/sale-goods.reader.js';
import { SaleEventPresenter } from './application/services/sale-event.presenter.js';
import { SALE_CAMPAIGN_REPOSITORY } from './application/ports/sale-campaign.repository.interface.js';
import { SequelizeSaleCampaignRepository } from './infrastructure/persistence/sequelize-sale-campaign.repository.js';
import { SaleCampaignModel } from './infrastructure/persistence/sale-campaign.model.js';
import { AdminSalesController } from './presentation/admin/admin-sales.controller.js';
import { SalesController } from './presentation/customer/sales.controller.js';
import { ReconcilePromotionsHandler } from './application/commands/reconcile-promotions/reconcile-promotions.handler.js';
import { ListReconciliationsHandler } from './application/queries/list-reconciliations/list-reconciliations.handler.js';
import { GetPromotionsHandler } from './application/queries/get-promotions/get-promotions.handler.js';
import { GetMyPromotionsHandler } from './application/queries/get-my-promotions/get-my-promotions.handler.js';
import { RECONCILIATION_REPOSITORY } from './application/ports/reconciliation.repository.interface.js';
import { SequelizeReconciliationRepository } from './infrastructure/persistence/sequelize-reconciliation.repository.js';
import { PromotionReconciliationModel } from './infrastructure/persistence/promotion-reconciliation.model.js';
import { CalculateVoucherLimitsHandler } from './application/queries/calculate-voucher-limits/calculate-voucher-limits.handler.js';
import { SimulateCouponHandler } from './application/queries/simulate-coupon/simulate-coupon.handler.js';
import { AddGiftHandler } from './application/commands/add-gift/add-gift.handler.js';
import { AdjustPointsHandler } from './application/commands/adjust-points/adjust-points.handler.js';
import { CatchUpPointsHandler } from './application/commands/catch-up-points/catch-up-points.handler.js';
import { FulfillGiftHandler } from './application/commands/fulfill-gift/fulfill-gift.handler.js';
import { RedeemRewardHandler } from './application/commands/redeem-reward/redeem-reward.handler.js';
import { RequestGiftDeliveryHandler } from './application/commands/request-gift-delivery/request-gift-delivery.handler.js';
import { GetLoyaltyQueueHandler } from './application/queries/get-loyalty-queue/get-loyalty-queue.handler.js';
import { GetMembershipHandler } from './application/queries/get-membership/get-membership.handler.js';
import { REWARD_REPOSITORY } from './application/ports/reward.repository.interface.js';
import { LoyaltyGiftModel } from './infrastructure/persistence/loyalty-gift.model.js';
import { LoyaltyRedemptionModel } from './infrastructure/persistence/loyalty-redemption.model.js';
import { SequelizeRewardRepository } from './infrastructure/persistence/sequelize-reward.repository.js';
import { AdminLoyaltyController } from './presentation/admin/admin-loyalty.controller.js';
import { MembershipController } from './presentation/customer/membership.controller.js';
import { CreditMaturedOrdersHandler } from './application/commands/credit-matured-orders/credit-matured-orders.handler.js';
import { CreditOrderPointsHandler } from './application/commands/credit-order-points/credit-order-points.handler.js';
import { RewardProfileHandler } from './application/commands/reward-profile/reward-profile.handler.js';
import { RewardReviewHandler } from './application/commands/reward-review/reward-review.handler.js';
import { SettleOrderCouponsHandler } from './application/commands/settle-order-coupons/settle-order-coupons.handler.js';
import { CreditPointsOnOrderCompletedHandler } from './application/event-handlers/credit-points-on-order-completed.handler.js';
import { RecountPointsOnRefundCompletedHandler } from './application/event-handlers/recount-points-on-refund-completed.handler.js';
import { RecountPointsOnSaleRefundedHandler } from './application/event-handlers/recount-points-on-sale-refunded.handler.js';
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
    IdentityModule,
    InventoryModule,
    MediaModule,
    PoliciesModule,
    PricingModule,
    ProductsModule,
    SequelizeModule.forFeature([
      CouponModel,
      VoucherClaimModel,
      PromotionReconciliationModel,
      SaleCampaignModel,
      LoyaltyLedgerModel,
      LoyaltyGiftModel,
      LoyaltyClaimModel,
      LoyaltyRedemptionModel,
    ]),
  ],
  controllers: [
    MembershipController,
    ClaimsController,
    PromotionsController,
    CouponsController,
    SalesController,
    AdminSalesController,
    VouchersController,
    AdminCouponsController,
    AdminLoyaltyController,
    AdminClaimsController,
  ],
  providers: [
    { provide: MISSION_RECORDS, useClass: SequelizeMissionRecords },
    { provide: COUPON_CATALOG, useClass: SequelizeCouponCatalog },
    { provide: SALE_CAMPAIGN_REPOSITORY, useClass: SequelizeSaleCampaignRepository },
    { provide: RECONCILIATION_REPOSITORY, useClass: SequelizeReconciliationRepository },
    { provide: CLAIM_REPOSITORY, useClass: SequelizeClaimRepository },
    { provide: REWARD_REPOSITORY, useClass: SequelizeRewardRepository },
    { provide: COUPON_REPOSITORY, useClass: SequelizeCouponRepository },
    { provide: POINT_LEDGER, useClass: SequelizePointLedger },
    { provide: SHOP_RECORDS, useClass: SequelizeShopRecords },
    { provide: PURCHASE_RECORDS, useClass: SequelizePurchaseRecords },
    BenefitCalculator,
    PointRecorder,
    CreditOrderPointsHandler,
    CreditMaturedOrdersHandler,
    AddGiftHandler,
    SimulateCouponHandler,
    CalculateVoucherLimitsHandler,
    ReconcilePromotionsHandler,
    ListReconciliationsHandler,
    GetPromotionsHandler,
    GetMyPromotionsHandler,
    StartSaleCampaignHandler,
    CancelSaleCampaignHandler,
    SaveWeeklySaleRuleHandler,
    RunWeeklySaleHandler,
    GetSaleCampaignsHandler,
    ListSaleCandidatesHandler,
    ListSaleEventsHandler,
    GetSaleEventHandler,
    SaleGoodsReader,
    SaleEventPresenter,
    IssueMemberCodeHandler,
    GetWalletHandler,
    CompareVouchersHandler,
    VoucherPresenter,
    AddCouponHandler,
    ChangeCouponHandler,
    RemoveCouponHandler,
    AnnounceExpiringVouchersHandler,
    RenewStandingOffersHandler,
    ListCouponsHandler,
    PreviewCouponHandler,
    CheckInHandler,
    SpinWheelHandler,
    ClaimMissionHandler,
    SaveVoucherHandler,
    GetRecentRewardsHandler,
    SubmitClaimHandler,
    ReviewClaimHandler,
    GetClaimHandler,
    AdjustPointsHandler,
    CatchUpPointsHandler,
    FulfillGiftHandler,
    RedeemRewardHandler,
    RequestGiftDeliveryHandler,
    GetLoyaltyQueueHandler,
    GetMembershipHandler,
    RewardReviewHandler,
    RewardProfileHandler,
    SettleOrderCouponsHandler,
    SettleCouponsOnOrderCompletedHandler,
    CreditPointsOnOrderCompletedHandler,
    RecountPointsOnRefundCompletedHandler,
    RecountPointsOnSaleRefundedHandler,
    RewardProfileOnProfileCompletedHandler,
    LoyaltyFacade,
  ],
  exports: [LoyaltyFacade],
})
export class LoyaltyModule {}
