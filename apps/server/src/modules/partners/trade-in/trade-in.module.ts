import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { receivingAccount } from '#platform/config/receiving-account.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { PaymentsModule } from '../../sales/payments/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
import { ApplyDisposalHandler } from './application/commands/apply-disposal/apply-disposal.handler.js';
import { DecideConditionCaseHandler } from './application/commands/decide-condition-case/decide-condition-case.handler.js';
import { DecideDisposalHandler } from './application/commands/decide-disposal/decide-disposal.handler.js';
import { FollowDueDatesHandler } from './application/commands/follow-due-dates/follow-due-dates.handler.js';
import { OfferDisposalHandler } from './application/commands/offer-disposal/offer-disposal.handler.js';
import { OfferFinalPriceHandler } from './application/commands/offer-final-price/offer-final-price.handler.js';
import { PublishUnitHandler } from './application/commands/publish-unit/publish-unit.handler.js';
import { RecordPawnPaymentHandler } from './application/commands/record-pawn-payment/record-pawn-payment.handler.js';
import { RepayDisposalHandler } from './application/commands/repay-disposal/repay-disposal.handler.js';
import { RequestPawnRefundHandler } from './application/commands/request-pawn-refund/request-pawn-refund.handler.js';
import { ReviewUnitHandler } from './application/commands/review-unit/review-unit.handler.js';
import { SettleBuybackHandler } from './application/commands/settle-buyback/settle-buyback.handler.js';
import { SubmitBuybackHandler } from './application/commands/submit-buyback/submit-buyback.handler.js';
import { SubmitPawnHandler } from './application/commands/submit-pawn/submit-pawn.handler.js';
import { TakeBuybackStepHandler } from './application/commands/take-buyback-step/take-buyback-step.handler.js';
import { TakeIntoStockHandler } from './application/commands/take-into-stock/take-into-stock.handler.js';
import { TakePawnStepHandler } from './application/commands/take-pawn-step/take-pawn-step.handler.js';
import { BUYBACK_REPOSITORY } from './application/ports/buyback.repository.interface.js';
import { ConditionsModule } from '../../catalog/conditions/index.js';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { EVIDENCE_STORE } from './application/ports/evidence.store.interface.js';
import { LISTING_REVIEW_REPOSITORY } from './application/ports/listing-review.repository.interface.js';
import { PAWN_REPOSITORY } from './application/ports/pawn.repository.interface.js';
import { type ITradeInOptions, TRADE_IN_OPTIONS } from './application/ports/trade-in-options.interface.js';
import { EstimateUnitHandler } from './application/queries/estimate-unit/estimate-unit.handler.js';
import { GetBuybackHandler } from './application/queries/get-buyback/get-buyback.handler.js';
import { GetPawnHandler } from './application/queries/get-pawn/get-pawn.handler.js';
import { MatchUnitHandler } from './application/queries/match-unit/match-unit.handler.js';
import { GetValuationHandler } from './application/queries/get-valuation/get-valuation.handler.js';
import { ListBuybacksHandler } from './application/queries/list-buybacks/list-buybacks.handler.js';
import { ListPawnsHandler } from './application/queries/list-pawns/list-pawns.handler.js';
import { BuybackChanger } from './application/services/buyback.changer.js';
import { ConditionCaseResolver } from './application/services/condition-case.resolver.js';
import { DisposalReader } from './application/services/disposal.reader.js';
import { ListingReviewChecker } from './application/services/listing-review.checker.js';
import { PawnCreditRefundSource, DisposalSurplusRefundSource } from './application/services/pawn-refund.sources.js';
import { PawnChanger } from './application/services/pawn.changer.js';
import { TradeItemFinder } from './application/services/trade-item.finder.js';
import { UnitPhotosBinder } from './application/services/unit-photos.binder.js';
import { BuybackEventModel } from './infrastructure/persistence/buyback-event.model.js';
import { BuybackPayoutModel } from './infrastructure/persistence/buyback-payout.model.js';
import { BuybackRequestModel } from './infrastructure/persistence/buyback-request.model.js';
import { ListingReviewModel } from './infrastructure/persistence/listing-review.model.js';
import { PawnContractModel } from './infrastructure/persistence/pawn-contract.model.js';
import { PawnDisposalEntryModel } from './infrastructure/persistence/pawn-disposal-entry.model.js';
import { PawnEventModel } from './infrastructure/persistence/pawn-event.model.js';
import { PawnPaymentModel } from './infrastructure/persistence/pawn-payment.model.js';
import { SequelizeBuybackRepository } from './infrastructure/persistence/sequelize-buyback.repository.js';
import { MediaEvidenceStore } from './infrastructure/media/media-evidence.store.js';
import { SequelizeListingReviewRepository } from './infrastructure/persistence/sequelize-listing-review.repository.js';
import { SequelizePawnRepository } from './infrastructure/persistence/sequelize-pawn.repository.js';
import { AdminBuybackController } from './presentation/admin/admin-buyback.controller.js';
import { AdminPawnDisposalController } from './presentation/admin/admin-pawn-disposal.controller.js';
import { AdminPawnController } from './presentation/admin/admin-pawn.controller.js';
import { BuybackController } from './presentation/customer/buyback.controller.js';
import { PawnController } from './presentation/customer/pawn.controller.js';
import { ConditionCaseController } from './presentation/customer/condition-case.controller.js';
import { ValuationController } from './presentation/customer/valuation.controller.js';
import { TradeInFacade } from './trade-in.facade.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { PoliciesModule } from '../../operations/policies/index.js';
import { SaleReturnsRegistry } from './application/services/sale-returns.registry.js';

@Module({
  imports: [
    ConditionsModule,
    CqrsModule,
    IdentityModule,
    InventoryModule,
    MediaModule,
    OrdersModule,
    PaymentsModule,
    PoliciesModule,
    ProductsModule,
    RefundsModule,
    SequelizeModule.forFeature([
      BuybackEventModel,
      BuybackPayoutModel,
      BuybackRequestModel,
      ListingReviewModel,
      PawnContractModel,
      PawnDisposalEntryModel,
      PawnEventModel,
      PawnPaymentModel,
    ]),
  ],
  controllers: [
    AdminBuybackController,
    AdminPawnDisposalController,
    AdminPawnController,
    BuybackController,
    PawnController,
    ConditionCaseController,
    ValuationController,
  ],
  providers: [
    { provide: BUYBACK_REPOSITORY, useClass: SequelizeBuybackRepository },
    { provide: PAWN_REPOSITORY, useClass: SequelizePawnRepository },
    { provide: LISTING_REVIEW_REPOSITORY, useClass: SequelizeListingReviewRepository },
    { provide: EVIDENCE_STORE, useClass: MediaEvidenceStore },
    {
      provide: TRADE_IN_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ITradeInOptions => ({
        receivingAccount: receivingAccount({
          SHOP_BANK_NAME: config.get('SHOP_BANK_NAME', { infer: true }),
          SHOP_BANK_ACCOUNT: config.get('SHOP_BANK_ACCOUNT', { infer: true }),
          SHOP_BANK_HOLDER: config.get('SHOP_BANK_HOLDER', { infer: true }),
        }),
      }),
    },
    BuybackChanger,
    ConditionCaseResolver,
    DisposalReader,
    SaleReturnsRegistry,
    ListingReviewChecker,
    PawnCreditRefundSource,
    DisposalSurplusRefundSource,
    PawnChanger,
    TradeItemFinder,
    UnitPhotosBinder,
    ApplyDisposalHandler,
    DecideConditionCaseHandler,
    DecideDisposalHandler,
    FollowDueDatesHandler,
    OfferDisposalHandler,
    OfferFinalPriceHandler,
    PublishUnitHandler,
    RecordPawnPaymentHandler,
    RepayDisposalHandler,
    RequestPawnRefundHandler,
    ReviewUnitHandler,
    SettleBuybackHandler,
    SubmitBuybackHandler,
    SubmitPawnHandler,
    TakeBuybackStepHandler,
    TakeIntoStockHandler,
    TakePawnStepHandler,
    EstimateUnitHandler,
    GetBuybackHandler,
    GetPawnHandler,
    GetValuationHandler,
    MatchUnitHandler,
    ListBuybacksHandler,
    ListPawnsHandler,
    TradeInFacade,
  ],
  exports: [TradeInFacade],
})
export class TradeInModule {}
