import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { TradeInModule } from '../../partners/trade-in/index.js';
import { OrdersModule } from '../orders/index.js';
import { PaymentsModule } from '../payments/index.js';
import { AnswerOfferHandler } from './application/commands/answer-offer/answer-offer.handler.js';
import { FulfillOfferHandler } from './application/commands/fulfill-offer/fulfill-offer.handler.js';
import { OfferSupportHandler } from './application/commands/offer-support/offer-support.handler.js';
import { RefundSaleHandler } from './application/commands/refund-sale/refund-sale.handler.js';
import { RequestReturnHandler } from './application/commands/request-return/request-return.handler.js';
import { RestockLineHandler } from './application/commands/restock-line/restock-line.handler.js';
import { ReviewReturnHandler } from './application/commands/review-return/review-return.handler.js';
import { RETURN_REPOSITORY } from './application/ports/return.repository.interface.js';
import { RETURN_EVIDENCE_STORE } from './application/ports/return-evidence.store.interface.js';
import { SALE_REFUND_REPOSITORY } from './application/ports/sale-refund.repository.interface.js';
import { GetOwnReturnHandler } from './application/queries/get-own-return/get-own-return.handler.js';
import { GetReturnHandler } from './application/queries/get-return/get-return.handler.js';
import { GetReturnOptionsHandler } from './application/queries/get-return-options/get-return-options.handler.js';
import { ListReturnsHandler } from './application/queries/list-returns/list-returns.handler.js';
import { ListSaleRefundsHandler } from './application/queries/list-sale-refunds/list-sale-refunds.handler.js';
import { OrderReturns } from './application/services/order.returns.js';
import { ReturnChanger } from './application/services/return.changer.js';
import { ReturnPresenter } from './application/services/return.presenter.js';
import { SaleRefunder } from './application/services/sale.refunder.js';
import { MediaReturnEvidenceStore } from './infrastructure/media/media-return-evidence.store.js';
import { OrderRefundModel } from './infrastructure/persistence/order-refund.model.js';
import { ReturnEventModel } from './infrastructure/persistence/return-event.model.js';
import { ReturnItemModel } from './infrastructure/persistence/return-item.model.js';
import { ReturnRequestModel } from './infrastructure/persistence/return-request.model.js';
import { SequelizeReturnRepository } from './infrastructure/persistence/sequelize-return.repository.js';
import { SequelizeSaleRefundRepository } from './infrastructure/persistence/sequelize-sale-refund.repository.js';
import { AdminReturnController } from './presentation/admin/admin-return.controller.js';
import { SaleRefundController } from './presentation/admin/sale-refund.controller.js';
import { ReturnController } from './presentation/customer/return.controller.js';
import { ReturnsFacade } from './returns.facade.js';
import { DisposalReturns } from './application/services/disposal.returns.js';

@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    InventoryModule,
    MediaModule,
    OrdersModule,
    PaymentsModule,
    ProductsModule,
    TradeInModule,
    SequelizeModule.forFeature([OrderRefundModel, ReturnEventModel, ReturnItemModel, ReturnRequestModel]),
  ],
  controllers: [AdminReturnController, ReturnController, SaleRefundController],
  providers: [
    { provide: RETURN_REPOSITORY, useClass: SequelizeReturnRepository },
    { provide: RETURN_EVIDENCE_STORE, useClass: MediaReturnEvidenceStore },
    { provide: SALE_REFUND_REPOSITORY, useClass: SequelizeSaleRefundRepository },
    ReturnsFacade,
    OrderReturns,
    DisposalReturns,
    ReturnChanger,
    ReturnPresenter,
    SaleRefunder,
    AnswerOfferHandler,
    FulfillOfferHandler,
    OfferSupportHandler,
    RefundSaleHandler,
    RequestReturnHandler,
    RestockLineHandler,
    ReviewReturnHandler,
    GetOwnReturnHandler,
    GetReturnHandler,
    GetReturnOptionsHandler,
    ListReturnsHandler,
    ListSaleRefundsHandler,
  ],
  exports: [ReturnsFacade],
})
export class ReturnsModule {}
