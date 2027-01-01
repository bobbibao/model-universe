import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { IdentityModule } from '../identity/index.js';
import { PoliciesModule } from '../../operations/policies/index.js';
import { UpdateClaimHandler } from './application/rewards/commands/submit-claim/update-claim.handler.js';
import { SubmitClaimHandler } from './application/rewards/commands/submit-claim/submit-claim.handler.js';
import { ReviewClaimHandler } from './application/rewards/commands/review-claim/review-claim.handler.js';
import { GetClaimHandler } from './application/rewards/queries/get-claim/get-claim.handler.js';
import { CLAIM_REPOSITORY } from './application/rewards/claim.repository.interface.js';
import { LoyaltyClaimModel } from './infrastructure/persistence/rewards/loyalty-claim.model.js';
import { ClaimRepository } from './infrastructure/persistence/rewards/claim.repository.js';
import { ClaimsController } from './presentation/customer/claims.controller.js';
import { AdminClaimsController } from './presentation/admin/admin-claims.controller.js';
import { CheckInHandler } from './application/points/commands/check-in/check-in.handler.js';
import { SpinWheelHandler } from './application/points/commands/spin-wheel/spin-wheel.handler.js';
import { AddWheelPrizeHandler } from './application/points/commands/add-wheel-prize/add-wheel-prize.handler.js';
import { ChangeWheelPrizeHandler } from './application/points/commands/change-wheel-prize/change-wheel-prize.handler.js';
import { RemoveWheelPrizeHandler } from './application/points/commands/remove-wheel-prize/remove-wheel-prize.handler.js';
import { ListWheelPrizesHandler } from './application/points/queries/list-wheel-prizes/list-wheel-prizes.handler.js';
import { GetWheelStatisticsHandler } from './application/points/queries/get-wheel-statistics/get-wheel-statistics.handler.js';
import { WHEEL_REPOSITORY } from './application/points/wheel.repository.interface.js';
import { WheelPrizeModel } from './infrastructure/persistence/points/wheel-prize.model.js';
import { WheelRepository } from './infrastructure/persistence/points/wheel.repository.js';
import { AdminWheelController } from './presentation/admin/admin-wheel.controller.js';
import { ClaimMissionHandler } from './application/points/commands/claim-mission/claim-mission.handler.js';
import { CheckReferralCodeHandler } from './application/points/queries/check-referral-code/check-referral-code.handler.js';
import { RedeemReferralHandler } from './application/points/commands/redeem-referral/redeem-referral.handler.js';
import { RedeemReferralOnAccountReferredHandler } from './application/points/commands/redeem-referral/redeem-referral-on-account-referred.handler.js';
import { SaveVoucherHandler } from './application/coupons/commands/save-voucher/save-voucher.handler.js';
import { GetRecentRewardsHandler } from './application/rewards/queries/get-recent-rewards/get-recent-rewards.handler.js';
import { MISSION_RECORDS } from './application/points/mission-records.interface.js';
import { MissionRecords } from './infrastructure/persistence/points/mission.records.js';
import { PromotionsController } from './presentation/customer/promotions.controller.js';
import { AddCouponHandler } from './application/coupons/commands/add-coupon/add-coupon.handler.js';
import { ChangeCouponHandler } from './application/coupons/commands/change-coupon/change-coupon.handler.js';
import { RemoveCouponHandler } from './application/coupons/commands/remove-coupon/remove-coupon.handler.js';
import { AnnounceExpiringVouchersHandler } from './application/coupons/commands/announce-expiring-vouchers/announce-expiring-vouchers.handler.js';
import { RenewStandingOffersHandler } from './application/coupons/commands/renew-standing-offers/renew-standing-offers.handler.js';
import { ListCouponsHandler } from './application/coupons/queries/list-coupons/list-coupons.handler.js';
import { PreviewCouponHandler } from './application/coupons/queries/preview-coupon/preview-coupon.handler.js';
import { COUPON_CATALOG } from './application/coupons/coupon-catalog.interface.js';
import { CouponCatalog } from './infrastructure/persistence/coupons/coupon.catalog.js';
import { AdminCouponsController } from './presentation/admin/admin-coupons.controller.js';
import { CouponsController } from './presentation/customer/coupons.controller.js';
import { IssueMemberCodeHandler } from './application/coupons/commands/issue-member-code/issue-member-code.handler.js';
import { ListFreeShippingHandler } from './application/coupons/queries/list-free-shipping/list-free-shipping.handler.js';
import { GetWalletHandler } from './application/coupons/queries/get-wallet/get-wallet.handler.js';
import { CompareVouchersHandler } from './application/coupons/queries/compare-vouchers/compare-vouchers.handler.js';
import { VoucherPresenter } from './application/coupons/voucher.presenter.js';
import { VouchersController } from './presentation/customer/vouchers.controller.js';
import { StartSaleCampaignHandler } from './application/sales/commands/start-sale-campaign/start-sale-campaign.handler.js';
import { CancelSaleCampaignHandler } from './application/sales/commands/cancel-sale-campaign/cancel-sale-campaign.handler.js';
import { SaveWeeklySaleRuleHandler } from './application/sales/commands/save-weekly-sale-rule/save-weekly-sale-rule.handler.js';
import { RunWeeklySaleHandler } from './application/sales/commands/run-weekly-sale/run-weekly-sale.handler.js';
import { GetSaleCampaignsHandler } from './application/sales/queries/get-sale-campaigns/get-sale-campaigns.handler.js';
import { ListSaleCandidatesHandler } from './application/sales/queries/list-sale-candidates/list-sale-candidates.handler.js';
import { ListSaleEventsHandler } from './application/sales/queries/list-sale-events/list-sale-events.handler.js';
import { GetSaleEventHandler } from './application/sales/queries/get-sale-event/get-sale-event.handler.js';
import { SaleGoodsReader } from './application/sales/sale-goods.reader.js';
import { SaleEventPresenter } from './application/sales/sale-event.presenter.js';
import { SALE_CAMPAIGN_REPOSITORY } from './application/sales/sale-campaign.repository.interface.js';
import { SaleCampaignRepository } from './infrastructure/persistence/sale-campaign.repository.js';
import { SaleCampaignModel } from './infrastructure/persistence/sale-campaign.model.js';
import { AdminSalesController } from './presentation/admin/admin-sales.controller.js';
import { SalesController } from './presentation/customer/sales.controller.js';
import { ReconcilePromotionsHandler } from './application/coupons/commands/reconcile-promotions/reconcile-promotions.handler.js';
import { ListReconciliationsHandler } from './application/coupons/queries/list-reconciliations/list-reconciliations.handler.js';
import { GetPromotionsHandler } from './application/coupons/queries/get-promotions/get-promotions.handler.js';
import { GetMyPromotionsHandler } from './application/coupons/queries/get-my-promotions/get-my-promotions.handler.js';
import { RECONCILIATION_REPOSITORY } from './application/coupons/reconciliation.repository.interface.js';
import { ReconciliationRepository } from './infrastructure/persistence/coupons/reconciliation.repository.js';
import { PromotionReconciliationModel } from './infrastructure/persistence/coupons/promotion-reconciliation.model.js';
import { CalculateVoucherLimitsHandler } from './application/coupons/queries/calculate-voucher-limits/calculate-voucher-limits.handler.js';
import { SimulateCouponHandler } from './application/coupons/queries/simulate-coupon/simulate-coupon.handler.js';
import { AddGiftHandler } from './application/rewards/commands/add-gift/add-gift.handler.js';
import { AdjustPointsHandler } from './application/points/commands/adjust-points/adjust-points.handler.js';
import { CatchUpPointsHandler } from './application/points/commands/catch-up-points/catch-up-points.handler.js';
import { FulfillGiftHandler } from './application/rewards/commands/fulfill-gift/fulfill-gift.handler.js';
import { RedeemRewardHandler } from './application/rewards/commands/redeem-reward/redeem-reward.handler.js';
import { RequestGiftDeliveryHandler } from './application/rewards/commands/request-gift-delivery/request-gift-delivery.handler.js';
import { GetLoyaltyQueueHandler } from './application/rewards/queries/get-loyalty-queue/get-loyalty-queue.handler.js';
import { GetMembershipHandler } from './application/points/queries/get-membership/get-membership.handler.js';
import { REWARD_REPOSITORY } from './application/rewards/reward.repository.interface.js';
import { LoyaltyGiftModel } from './infrastructure/persistence/rewards/loyalty-gift.model.js';
import { LoyaltyRedemptionModel } from './infrastructure/persistence/rewards/loyalty-redemption.model.js';
import { SaveFreeShippingHandler } from './application/rewards/commands/save-free-shipping/save-free-shipping.handler.js';
import { ListFreeShippingRewardsHandler } from './application/rewards/queries/list-free-shipping-rewards/list-free-shipping-rewards.handler.js';
import { FreeShippingRewardModel } from './infrastructure/persistence/rewards/free-shipping-reward.model.js';
import { RewardRepository } from './infrastructure/persistence/rewards/reward.repository.js';
import { AdminLoyaltyController } from './presentation/admin/admin-loyalty.controller.js';
import { MembershipController } from './presentation/customer/membership.controller.js';
import { CreditMaturedOrdersHandler } from './application/points/commands/credit-matured-orders/credit-matured-orders.handler.js';
import { CreditOrderPointsHandler } from './application/points/commands/credit-order-points/credit-order-points.handler.js';
import { RewardProfileHandler } from './application/points/commands/reward-profile/reward-profile.handler.js';
import { RewardReviewHandler } from './application/points/commands/reward-review/reward-review.handler.js';
import { SettleOrderCouponsHandler } from './application/coupons/commands/settle-order-coupons/settle-order-coupons.handler.js';
import { CreditPointsOnOrderCompletedHandler } from './application/points/credit-points-on-order-completed.handler.js';
import { RecountPointsOnRefundCompletedHandler } from './application/points/recount-points-on-refund-completed.handler.js';
import { RecountPointsOnSaleRefundedHandler } from './application/points/recount-points-on-sale-refunded.handler.js';
import { RewardProfileOnProfileCompletedHandler } from './application/points/reward-profile-on-profile-completed.handler.js';
import { SettleCouponsOnOrderCompletedHandler } from './application/coupons/settle-coupons-on-order-completed.handler.js';
import { COUPON_REPOSITORY } from './application/coupons/coupon.repository.interface.js';
import { POINT_LEDGER } from './application/points/point-ledger.interface.js';
import { PURCHASE_RECORDS } from './application/points/purchase-records.interface.js';
import { SHOP_RECORDS } from './application/coupons/shop-records.interface.js';
import { BenefitCalculator } from './application/coupons/benefit.calculator.js';
import { PointRecorder } from './application/points/point.recorder.js';
import { CouponModel } from './infrastructure/persistence/coupons/coupon.model.js';
import { LoyaltyLedgerModel } from './infrastructure/persistence/points/loyalty-ledger.model.js';
import { CouponRepository } from './infrastructure/persistence/coupons/coupon.repository.js';
import { PointLedger } from './infrastructure/persistence/points/point.ledger.js';
import { PurchaseRecords } from './infrastructure/persistence/points/purchase.records.js';
import { ShopRecords } from './infrastructure/persistence/coupons/shop.records.js';
import { VoucherClaimModel } from './infrastructure/persistence/coupons/voucher-claim.model.js';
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
      FreeShippingRewardModel,
      LoyaltyClaimModel,
      LoyaltyRedemptionModel,
      WheelPrizeModel,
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
    AdminWheelController,
  ],
  providers: [
    { provide: MISSION_RECORDS, useClass: MissionRecords },
    { provide: COUPON_CATALOG, useClass: CouponCatalog },
    { provide: SALE_CAMPAIGN_REPOSITORY, useClass: SaleCampaignRepository },
    { provide: RECONCILIATION_REPOSITORY, useClass: ReconciliationRepository },
    { provide: CLAIM_REPOSITORY, useClass: ClaimRepository },
    { provide: REWARD_REPOSITORY, useClass: RewardRepository },
    { provide: COUPON_REPOSITORY, useClass: CouponRepository },
    { provide: WHEEL_REPOSITORY, useClass: WheelRepository },
    { provide: POINT_LEDGER, useClass: PointLedger },
    { provide: SHOP_RECORDS, useClass: ShopRecords },
    { provide: PURCHASE_RECORDS, useClass: PurchaseRecords },
    BenefitCalculator,
    PointRecorder,
    CreditOrderPointsHandler,
    CreditMaturedOrdersHandler,
    AddGiftHandler,
    SaveFreeShippingHandler,
    ListFreeShippingRewardsHandler,
    ListFreeShippingHandler,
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
    AddWheelPrizeHandler,
    ChangeWheelPrizeHandler,
    RemoveWheelPrizeHandler,
    ListWheelPrizesHandler,
    GetWheelStatisticsHandler,
    ClaimMissionHandler,
    CheckReferralCodeHandler,
    RedeemReferralHandler,
    SaveVoucherHandler,
    GetRecentRewardsHandler,
    SubmitClaimHandler,
    UpdateClaimHandler,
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
    RedeemReferralOnAccountReferredHandler,
    LoyaltyFacade,
  ],
  exports: [LoyaltyFacade],
})
export class LoyaltyModule {}
