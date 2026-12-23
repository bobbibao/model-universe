import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { CancelPaymentLinksHandler } from './application/commands/cancel-payment-links/cancel-payment-links.handler.js';
import { CheckAllPayoutsHandler } from './application/commands/check-all-payouts/check-all-payouts.handler.js';
import { CheckRefundPayoutHandler } from './application/commands/check-refund-payout/check-refund-payout.handler.js';
import { ConfirmRefundHandler } from './application/commands/confirm-refund/confirm-refund.handler.js';
import { DecideRefundHandler } from './application/commands/decide-refund/decide-refund.handler.js';
import { RefundAllToSourceHandler } from './application/commands/refund-all-to-source/refund-all-to-source.handler.js';
import { RefundToSourceHandler } from './application/commands/refund-to-source/refund-to-source.handler.js';
import { SendRefundPayoutHandler } from './application/commands/send-refund-payout/send-refund-payout.handler.js';
import { PreviewRefundToSourceHandler } from './application/queries/preview-refund-to-source/preview-refund-to-source.handler.js';
import { PAYOUT_GATEWAY } from './application/ports/payout-gateway.interface.js';
import { type IRefundOptions, REFUND_OPTIONS } from './application/ports/refund-options.interface.js';
import { AutomaticPayoutSender } from './application/services/automatic-payout.sender.js';
import { PayoutRecorder } from './application/services/payout.recorder.js';
import { SourceRefundPlanner } from './application/services/source-refund.planner.js';
import { PayosPayoutGateway } from './infrastructure/payos/payos-payout.gateway.js';
import { RequestRefundHandler } from './application/commands/request-refund/request-refund.handler.js';
import { ListRefundsHandler } from './application/queries/list-refunds/list-refunds.handler.js';
import { AdminRefundController } from './presentation/admin/admin-refund.controller.js';
import { OrderRefundController } from './presentation/customer/order-refund.controller.js';
import { CreatePaymentLinkHandler } from './application/commands/create-payment-link/create-payment-link.handler.js';
import { ReconcileAllOpenLinksHandler } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.handler.js';
import { ReconcilePayableHandler } from './application/commands/reconcile-payable/reconcile-payable.handler.js';
import { RecordCollectionHandler } from './application/commands/record-collection/record-collection.handler.js';
import { RecordProviderPaymentHandler } from './application/commands/record-provider-payment/record-provider-payment.handler.js';
import { RecordVerifiedTransferHandler } from './application/commands/record-verified-transfer/record-verified-transfer.handler.js';
import { CancelPaymentLinksOnOrderCancelledHandler } from './application/event-handlers/cancel-payment-links-on-order-cancelled.handler.js';
import { BANK_CONFIRMATION_VERIFIER } from './application/ports/bank-confirmation.verifier.interface.js';
import { REFUND_REPOSITORY } from './application/ports/refund.repository.interface.js';
import { OrderRefundSource } from './application/services/order-refund.source.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import { PaymentLinkReconciler } from './application/services/payment-link.reconciler.js';
import { PaymentLinkUpdater } from './application/services/payment-link.updater.js';
import { PAYMENT_GATEWAY } from './application/ports/payment-gateway.interface.js';
import { PAYMENT_LEDGER } from './application/ports/payment-ledger.interface.js';
import { PAYMENT_LINK_REPOSITORY } from './application/ports/payment-link.repository.interface.js';
import {
  type IPaymentOptions,
  PAYMENT_OPTIONS,
} from './application/commands/create-payment-link/payment-options.interface.js';
import { GetPaymentStatusHandler } from './application/queries/get-payment-status/get-payment-status.handler.js';
import { ReceiptRecorder } from './application/services/receipt.recorder.js';
import {
  BANK_CONFIRMATION_OPTIONS,
  type IBankConfirmationOptions,
} from './infrastructure/bank/bank-confirmation-options.interface.js';
import { HmacBankConfirmationVerifier } from './infrastructure/bank/hmac-bank-confirmation.verifier.js';
import {
  type IPayosOptions,
  PAYOS_OPTIONS,
  PAYOS_PAYOUT_OPTIONS,
} from './infrastructure/payos/payos-options.interface.js';
import { PayosGateway } from './infrastructure/payos/payos.gateway.js';
import { MoneyOperationModel } from './infrastructure/persistence/money-operation.model.js';
import { OrderPrepaymentModel } from './infrastructure/persistence/order-prepayment.model.js';
import { OrderReceiptModel } from './infrastructure/persistence/order-receipt.model.js';
import { PaymentLinkModel } from './infrastructure/persistence/payment-link.model.js';
import { PaymentSourceModel } from './infrastructure/persistence/payment-source.model.js';
import { SequelizePaymentLinkRepository } from './infrastructure/persistence/sequelize-payment-link.repository.js';
import { SequelizePaymentLedger } from './infrastructure/persistence/sequelize-payment.ledger.js';
import { SequelizeRefundRepository } from './infrastructure/persistence/sequelize-refund.repository.js';
import { PaymentsFacade } from './payments.facade.js';
import { AdminOrderPaymentController } from './presentation/admin/admin-order-payment.controller.js';
import { OrderPaymentController } from './presentation/customer/order-payment.controller.js';
import { BankConfirmationController } from './presentation/webhooks/bank-confirmation.controller.js';
import { PayosWebhookController } from './presentation/webhooks/payos-webhook.controller.js';

@Module({
  imports: [
    CqrsModule,
    SequelizeModule.forFeature([
      PaymentLinkModel,
      PaymentSourceModel,
      OrderPrepaymentModel,
      OrderReceiptModel,
      MoneyOperationModel,
    ]),
  ],
  controllers: [
    PayosWebhookController,
    BankConfirmationController,
    OrderRefundController,
    AdminRefundController,
    OrderPaymentController,
    AdminOrderPaymentController,
  ],
  providers: [
    { provide: PAYMENT_GATEWAY, useClass: PayosGateway },
    { provide: PAYOUT_GATEWAY, useClass: PayosPayoutGateway },
    { provide: PAYMENT_LINK_REPOSITORY, useClass: SequelizePaymentLinkRepository },
    { provide: PAYMENT_LEDGER, useClass: SequelizePaymentLedger },
    { provide: REFUND_REPOSITORY, useClass: SequelizeRefundRepository },
    { provide: BANK_CONFIRMATION_VERIFIER, useClass: HmacBankConfirmationVerifier },
    {
      provide: BANK_CONFIRMATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IBankConfirmationOptions => ({
        signingSecret: config.get('BANK_EVENT_SIGNING_SECRET', { infer: true }),
      }),
    },
    {
      provide: PAYMENT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPaymentOptions => ({
        linkMinutes: config.get('PAYOS_LINK_MINUTES', { infer: true }),
        shopPublicUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
      }),
    },
    {
      provide: PAYOS_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPayosOptions => {
        const clientId = config.get('PAYOS_CLIENT_ID', { infer: true });
        const apiKey = config.get('PAYOS_API_KEY', { infer: true });
        const checksumKey = config.get('PAYOS_CHECKSUM_KEY', { infer: true });
        return { credentials: clientId && apiKey && checksumKey ? { clientId, apiKey, checksumKey } : null };
      },
    },
    {
      provide: PAYOS_PAYOUT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPayosOptions => {
        const clientId = config.get('PAYOS_PAYOUT_CLIENT_ID', { infer: true });
        const apiKey = config.get('PAYOS_PAYOUT_API_KEY', { infer: true });
        const checksumKey = config.get('PAYOS_PAYOUT_CHECKSUM_KEY', { infer: true });
        return { credentials: clientId && apiKey && checksumKey ? { clientId, apiKey, checksumKey } : null };
      },
    },
    {
      provide: REFUND_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IRefundOptions => ({
        isAutomatic: config.get('REFUND_TO_SOURCE_AUTO', { infer: true }),
      }),
    },
    PayableRegistry,
    PaymentLinkUpdater,
    PaymentLinkReconciler,
    ReceiptRecorder,
    OrderRefundSource,
    RefundSourceRegistry,
    SourceRefundPlanner,
    PayoutRecorder,
    AutomaticPayoutSender,
    RefundToSourceHandler,
    RefundAllToSourceHandler,
    SendRefundPayoutHandler,
    CheckRefundPayoutHandler,
    CheckAllPayoutsHandler,
    PreviewRefundToSourceHandler,
    RequestRefundHandler,
    DecideRefundHandler,
    ConfirmRefundHandler,
    ListRefundsHandler,
    CreatePaymentLinkHandler,
    RecordProviderPaymentHandler,
    RecordVerifiedTransferHandler,
    RecordCollectionHandler,
    ReconcilePayableHandler,
    ReconcileAllOpenLinksHandler,
    CancelPaymentLinksHandler,
    GetPaymentStatusHandler,
    CancelPaymentLinksOnOrderCancelledHandler,
    PaymentsFacade,
  ],
  exports: [PaymentsFacade],
})
export class PaymentsModule {}
