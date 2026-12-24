import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { receivingAccount } from '#platform/config/receiving-account.js';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { OrdersModule } from '../orders/index.js';
import { PaymentsFacade, PaymentsModule } from '../payments/index.js';
import { RefundsFacade, RefundsModule } from '../refunds/index.js';
import { AttachEvidenceHandler } from './application/commands/attach-evidence/attach-evidence.handler.js';
import { CancelHoldHandler } from './application/commands/cancel-hold/cancel-hold.handler.js';
import { ConfirmDeliveryHandler } from './application/commands/confirm-delivery/confirm-delivery.handler.js';
import { CreateHoldHandler } from './application/commands/create-hold/create-hold.handler.js';
import { DisputeHoldHandler } from './application/commands/dispute-hold/dispute-hold.handler.js';
import { ExtendHoldHandler } from './application/commands/extend-hold/extend-hold.handler.js';
import { FollowDeadlinesHandler } from './application/commands/follow-deadlines/follow-deadlines.handler.js';
import { FollowOrderHandler } from './application/commands/follow-order/follow-order.handler.js';
import { RecordTransferHandler } from './application/commands/record-transfer/record-transfer.handler.js';
import { RequestDeliveryHandler } from './application/commands/request-delivery/request-delivery.handler.js';
import { ResolveDisputeHandler } from './application/commands/resolve-dispute/resolve-dispute.handler.js';
import { ReversePaymentHandler } from './application/commands/reverse-payment/reverse-payment.handler.js';
import { WithdrawDeliveryRequestHandler } from './application/commands/withdraw-delivery-request/withdraw-delivery-request.handler.js';
import { FollowOrderOnOrderCancelledHandler } from './application/event-handlers/follow-order-on-order-cancelled.handler.js';
import { FollowOrderOnOrderCompletedHandler } from './application/event-handlers/follow-order-on-order-completed.handler.js';
import { GetHoldHandler } from './application/queries/get-hold/get-hold.handler.js';
import { GetOwnHoldHandler } from './application/queries/get-own-hold/get-own-hold.handler.js';
import { ListHoldsHandler } from './application/queries/list-holds/list-holds.handler.js';
import { ListOwnHoldsHandler } from './application/queries/list-own-holds/list-own-holds.handler.js';
import { QuoteHoldHandler } from './application/queries/quote-hold/quote-hold.handler.js';
import { HOLD_OPTIONS, type IHoldOptions } from './application/ports/hold-options.interface.js';
import { HOLD_REPOSITORY } from './application/ports/hold.repository.interface.js';
import { HOLD_POLICY_READER } from './application/ports/hold-policy.reader.interface.js';
import { HoldRefundSource } from './application/services/hold-refund.source.js';
import { HoldChanger } from './application/services/hold.changer.js';
import { HoldLedgerKeeper } from './application/services/hold.ledger-keeper.js';
import { HoldOffers } from './application/services/hold.offers.js';
import { TransferBooker } from './application/services/transfer.booker.js';
import { HoldEventModel } from './infrastructure/persistence/hold-event.model.js';
import { HoldPaymentModel } from './infrastructure/persistence/hold-payment.model.js';
import { HoldModel } from './infrastructure/persistence/hold.model.js';
import { SequelizeHoldRepository } from './infrastructure/persistence/sequelize-hold.repository.js';
import { SequelizeHoldPolicyReader } from './infrastructure/persistence/sequelize-hold-policy.reader.js';
import { AdminReservationController } from './presentation/admin/admin-reservation.controller.js';
import { ReservationController } from './presentation/customer/reservation.controller.js';
import { ReservationsFacade } from './reservations.facade.js';

@Module({
  imports: [
    CqrsModule,
    IdentityModule,
    InventoryModule,
    LoyaltyModule,
    MediaModule,
    OrdersModule,
    PaymentsModule,
    PricingModule,
    ProductsModule,
    RefundsModule,
    SequelizeModule.forFeature([HoldEventModel, HoldModel, HoldPaymentModel]),
  ],
  controllers: [AdminReservationController, ReservationController],
  providers: [
    { provide: HOLD_REPOSITORY, useClass: SequelizeHoldRepository },
    { provide: HOLD_POLICY_READER, useClass: SequelizeHoldPolicyReader },
    {
      provide: HOLD_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IHoldOptions => ({
        receivingAccount: receivingAccount({
          SHOP_BANK_NAME: config.get('SHOP_BANK_NAME', { infer: true }),
          SHOP_BANK_ACCOUNT: config.get('SHOP_BANK_ACCOUNT', { infer: true }),
          SHOP_BANK_HOLDER: config.get('SHOP_BANK_HOLDER', { infer: true }),
        }),
      }),
    },
    HoldChanger,
    HoldLedgerKeeper,
    HoldOffers,
    HoldRefundSource,
    TransferBooker,
    AttachEvidenceHandler,
    CancelHoldHandler,
    ConfirmDeliveryHandler,
    CreateHoldHandler,
    DisputeHoldHandler,
    ExtendHoldHandler,
    FollowDeadlinesHandler,
    FollowOrderHandler,
    RecordTransferHandler,
    RequestDeliveryHandler,
    ResolveDisputeHandler,
    ReversePaymentHandler,
    WithdrawDeliveryRequestHandler,
    FollowOrderOnOrderCancelledHandler,
    FollowOrderOnOrderCompletedHandler,
    GetHoldHandler,
    GetOwnHoldHandler,
    ListHoldsHandler,
    ListOwnHoldsHandler,
    QuoteHoldHandler,
    ReservationsFacade,
  ],
  exports: [ReservationsFacade],
})
export class ReservationsModule implements OnModuleInit {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly refunds: RefundsFacade,
    private readonly ledgerKeeper: HoldLedgerKeeper,
    private readonly refundSource: HoldRefundSource,
  ) {}

  onModuleInit(): void {
    this.payments.registerLedgerKeeper(this.ledgerKeeper);
    this.refunds.registerSource(this.refundSource);
  }
}
