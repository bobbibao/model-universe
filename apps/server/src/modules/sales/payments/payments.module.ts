import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { receivingAccount } from '#platform/config/receiving-account.js';
import { CancelPaymentLinksHandler } from './application/commands/cancel-payment-links/cancel-payment-links.handler.js';
import { CreatePaymentLinkHandler } from './application/commands/create-payment-link/create-payment-link.handler.js';
import {
  type IPaymentOptions,
  PAYMENT_OPTIONS,
} from './application/commands/create-payment-link/payment-options.interface.js';
import { ReconcileAllOpenLinksHandler } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.handler.js';
import { ReconcilePayableHandler } from './application/commands/reconcile-payable/reconcile-payable.handler.js';
import { RecordCollectionHandler } from './application/commands/record-collection/record-collection.handler.js';
import { RecordProviderPaymentHandler } from './application/commands/record-provider-payment/record-provider-payment.handler.js';
import { RecordVerifiedTransferHandler } from './application/commands/record-verified-transfer/record-verified-transfer.handler.js';
import { CancelPaymentLinksOnOrderCancelledHandler } from './application/event-handlers/cancel-payment-links-on-order-cancelled.handler.js';
import { PAYMENT_GATEWAY } from './application/ports/payment-gateway.interface.js';
import { PAYMENT_LEDGER } from './application/ports/payment-ledger.interface.js';
import { PAYMENT_LINK_REPOSITORY } from './application/ports/payment-link.repository.interface.js';
import { GetPaymentStatusHandler } from './application/queries/get-payment-status/get-payment-status.handler.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import { PaymentLinkReconciler } from './application/services/payment-link.reconciler.js';
import { PaymentLinkUpdater } from './application/services/payment-link.updater.js';
import { CollectionRecorder } from './application/services/collection.recorder.js';
import { ReceiptRecorder } from './application/services/receipt.recorder.js';
import { type IPayosOptions, PAYOS_OPTIONS } from './infrastructure/payos/payos-options.interface.js';
import { PayosGateway } from './infrastructure/payos/payos.gateway.js';
import { OrderPrepaymentModel } from './infrastructure/persistence/order-prepayment.model.js';
import { OrderReceiptModel } from './infrastructure/persistence/order-receipt.model.js';
import { PaymentLinkModel } from './infrastructure/persistence/payment-link.model.js';
import { PaymentSourceModel } from './infrastructure/persistence/payment-source.model.js';
import { SequelizePaymentLinkRepository } from './infrastructure/persistence/sequelize-payment-link.repository.js';
import { SequelizePaymentLedger } from './infrastructure/persistence/sequelize-payment.ledger.js';
import { PaymentsFacade } from './payments.facade.js';
import { AdminOrderPaymentController } from './presentation/admin/admin-order-payment.controller.js';
import { OrderPaymentController } from './presentation/customer/order-payment.controller.js';
import { PayosWebhookController } from './presentation/webhooks/payos-webhook.controller.js';

@Module({
  imports: [
    CqrsModule,
    SequelizeModule.forFeature([PaymentLinkModel, PaymentSourceModel, OrderPrepaymentModel, OrderReceiptModel]),
  ],
  controllers: [PayosWebhookController, OrderPaymentController, AdminOrderPaymentController],
  providers: [
    { provide: PAYMENT_GATEWAY, useClass: PayosGateway },
    { provide: PAYMENT_LINK_REPOSITORY, useClass: SequelizePaymentLinkRepository },
    { provide: PAYMENT_LEDGER, useClass: SequelizePaymentLedger },
    {
      provide: PAYMENT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPaymentOptions => ({
        linkMinutes: config.get('PAYOS_LINK_MINUTES', { infer: true }),
        shopPublicUrl: config.get('SHOP_PUBLIC_URL', { infer: true }),
        receivingAccount: receivingAccount({
          SHOP_BANK_NAME: config.get('SHOP_BANK_NAME', { infer: true }),
          SHOP_BANK_ACCOUNT: config.get('SHOP_BANK_ACCOUNT', { infer: true }),
          SHOP_BANK_HOLDER: config.get('SHOP_BANK_HOLDER', { infer: true }),
        }),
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
    PayableRegistry,
    PaymentLinkUpdater,
    PaymentLinkReconciler,
    ReceiptRecorder,
    CollectionRecorder,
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
