import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { receivingAccount } from '#platform/config/receiving-account.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { PaymentsModule } from '../../sales/payments/index.js';
import { RefundsModule } from '../../sales/refunds/index.js';
import { ApplyDisposalHandler } from './application/pawns/commands/apply-disposal/apply-disposal.handler.js';
import { DecideConditionCaseHandler } from './application/condition-cases/commands/decide-condition-case/decide-condition-case.handler.js';
import { DecideDisposalHandler } from './application/pawns/commands/decide-disposal/decide-disposal.handler.js';
import { FollowDueDatesHandler } from './application/pawns/commands/follow-due-dates/follow-due-dates.handler.js';
import { OfferDisposalHandler } from './application/pawns/commands/offer-disposal/offer-disposal.handler.js';
import { OfferFinalPriceHandler } from './application/buybacks/commands/offer-final-price/offer-final-price.handler.js';
import { PublishUnitHandler } from './application/units/commands/publish-unit/publish-unit.handler.js';
import { RecordPawnPaymentHandler } from './application/pawns/commands/record-pawn-payment/record-pawn-payment.handler.js';
import { RepayDisposalHandler } from './application/pawns/commands/repay-disposal/repay-disposal.handler.js';
import { RequestPawnRefundHandler } from './application/pawns/commands/request-pawn-refund/request-pawn-refund.handler.js';
import { ReviewUnitHandler } from './application/units/commands/review-unit/review-unit.handler.js';
import { SettleBuybackHandler } from './application/buybacks/commands/settle-buyback/settle-buyback.handler.js';
import { SubmitBuybackHandler } from './application/buybacks/commands/submit-buyback/submit-buyback.handler.js';
import { SubmitPawnHandler } from './application/pawns/commands/submit-pawn/submit-pawn.handler.js';
import { TakeBuybackStepHandler } from './application/buybacks/commands/take-buyback-step/take-buyback-step.handler.js';
import { TakeIntoStockHandler } from './application/units/commands/take-into-stock/take-into-stock.handler.js';
import { TakePawnStepHandler } from './application/pawns/commands/take-pawn-step/take-pawn-step.handler.js';
import { BUYBACK_REPOSITORY } from './application/buybacks/ports/buyback.repository.interface.js';
import { ConditionsModule } from '../../catalog/conditions/index.js';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { EVIDENCE_STORE } from './application/shared/ports/evidence.store.interface.js';
import { LISTING_REVIEW_REPOSITORY } from './application/units/ports/listing-review.repository.interface.js';
import { PAWN_REPOSITORY } from './application/pawns/ports/pawn.repository.interface.js';
import { type ITradeInOptions, TRADE_IN_OPTIONS } from './application/shared/ports/trade-in-options.interface.js';
import { EstimateUnitHandler } from './application/valuation/queries/estimate-unit/estimate-unit.handler.js';
import { GetBuybackHandler } from './application/buybacks/queries/get-buyback/get-buyback.handler.js';
import { GetPawnHandler } from './application/pawns/queries/get-pawn/get-pawn.handler.js';
import { MatchUnitHandler } from './application/valuation/queries/match-unit/match-unit.handler.js';
import { GetValuationHandler } from './application/valuation/queries/get-valuation/get-valuation.handler.js';
import { ListBuybacksHandler } from './application/buybacks/queries/list-buybacks/list-buybacks.handler.js';
import { ListPawnsHandler } from './application/pawns/queries/list-pawns/list-pawns.handler.js';
import { BuybackChanger } from './application/buybacks/services/buyback.changer.js';
import { ConditionCaseResolver } from './application/condition-cases/services/condition-case.resolver.js';
import { DisposalReader } from './application/pawns/services/disposal.reader.js';
import { ListingReviewChecker } from './application/units/services/listing-review.checker.js';
import {
  PawnCreditRefundSource,
  DisposalSurplusRefundSource,
} from './application/pawns/services/pawn-refund.sources.js';
import { PawnChanger } from './application/pawns/services/pawn.changer.js';
import { TradeItemFinder } from './application/valuation/services/trade-item.finder.js';
import { UnitPhotosBinder } from './application/units/services/unit-photos.binder.js';
import { BuybackEventModel } from './infrastructure/persistence/buybacks/buyback-event.model.js';
import { BuybackPayoutModel } from './infrastructure/persistence/buybacks/buyback-payout.model.js';
import { BuybackRequestModel } from './infrastructure/persistence/buybacks/buyback-request.model.js';
import { ListingReviewModel } from './infrastructure/persistence/units/listing-review.model.js';
import { PawnContractModel } from './infrastructure/persistence/pawns/pawn-contract.model.js';
import { PawnDisposalEntryModel } from './infrastructure/persistence/pawns/pawn-disposal-entry.model.js';
import { PawnEventModel } from './infrastructure/persistence/pawns/pawn-event.model.js';
import { PawnPaymentModel } from './infrastructure/persistence/pawns/pawn-payment.model.js';
import { SequelizeBuybackRepository } from './infrastructure/persistence/buybacks/sequelize-buyback.repository.js';
import { MediaEvidenceStore } from './infrastructure/media/media-evidence.store.js';
import { SequelizeListingReviewRepository } from './infrastructure/persistence/units/sequelize-listing-review.repository.js';
import { SequelizePawnRepository } from './infrastructure/persistence/pawns/sequelize-pawn.repository.js';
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
import { SaleReturnsRegistry } from './application/shared/services/sale-returns.registry.js';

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
