import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { MediaModule } from '../../catalog/media/index.js';
import { PaymentsModule } from '../payments/index.js';
import { CheckAllPayoutsHandler } from './application/commands/check-all-payouts/check-all-payouts.handler.js';
import { CheckRefundPayoutHandler } from './application/commands/check-refund-payout/check-refund-payout.handler.js';
import { ConfirmManualRefundHandler } from './application/commands/confirm-manual-refund/confirm-manual-refund.handler.js';
import { ConfirmRefundHandler } from './application/commands/confirm-refund/confirm-refund.handler.js';
import { DecideRefundHandler } from './application/commands/decide-refund/decide-refund.handler.js';
import { RefundAllToSourceHandler } from './application/commands/refund-all-to-source/refund-all-to-source.handler.js';
import { RefundToSourceHandler } from './application/commands/refund-to-source/refund-to-source.handler.js';
import { RequestRefundHandler } from './application/commands/request-refund/request-refund.handler.js';
import { SendRefundPayoutHandler } from './application/commands/send-refund-payout/send-refund-payout.handler.js';
import { BANK_CONFIRMATION_VERIFIER } from './application/ports/bank-confirmation.verifier.interface.js';
import { PAYOUT_GATEWAY } from './application/ports/payout-gateway.interface.js';
import { type IRefundOptions, REFUND_OPTIONS } from './application/ports/refund-options.interface.js';
import { REFUND_REPOSITORY } from './application/ports/refund.repository.interface.js';
import { ListCustomerRefundsHandler } from './application/queries/list-customer-refunds/list-customer-refunds.handler.js';
import { ListRefundsOfRecordHandler } from './application/queries/list-refunds-of-record/list-refunds-of-record.handler.js';
import { ListRefundsHandler } from './application/queries/list-refunds/list-refunds.handler.js';
import { PreviewRefundToSourceHandler } from './application/queries/preview-refund-to-source/preview-refund-to-source.handler.js';
import { AutomaticPayoutSender } from './application/services/automatic-payout.sender.js';
import { OrderRefundSource } from './application/services/order-refund.source.js';
import { PayoutRecorder } from './application/services/payout.recorder.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';
import { SourceRefundPlanner } from './application/services/source-refund.planner.js';
import {
  BANK_CONFIRMATION_OPTIONS,
  type IBankConfirmationOptions,
} from './infrastructure/bank/bank-confirmation-options.interface.js';
import { HmacBankConfirmationVerifier } from './infrastructure/bank/hmac-bank-confirmation.verifier.js';
import {
  type IPayosPayoutOptions,
  PAYOS_PAYOUT_OPTIONS,
} from './infrastructure/payos/payos-payout-options.interface.js';
import { PayosPayoutGateway } from './infrastructure/payos/payos-payout.gateway.js';
import { MoneyOperationModel } from './infrastructure/persistence/money-operation.model.js';
import { SequelizeRefundRepository } from './infrastructure/persistence/sequelize-refund.repository.js';
import { AdminRefundController } from './presentation/admin/admin-refund.controller.js';
import { OrderRefundController } from './presentation/customer/order-refund.controller.js';
import { BankConfirmationController } from './presentation/webhooks/bank-confirmation.controller.js';
import { TRANSFER_PHOTO_STORE } from './application/ports/transfer-photo.store.interface.js';
import { RefundCompleter } from './application/services/refund.completer.js';
import { MediaTransferPhotoStore } from './infrastructure/media/media-transfer-photo.store.js';
import { RefundsFacade } from './refunds.facade.js';

@Module({
  imports: [CqrsModule, MediaModule, PaymentsModule, SequelizeModule.forFeature([MoneyOperationModel])],
  controllers: [BankConfirmationController, OrderRefundController, AdminRefundController],
  providers: [
    { provide: PAYOUT_GATEWAY, useClass: PayosPayoutGateway },
    { provide: REFUND_REPOSITORY, useClass: SequelizeRefundRepository },
    { provide: TRANSFER_PHOTO_STORE, useClass: MediaTransferPhotoStore },
    { provide: BANK_CONFIRMATION_VERIFIER, useClass: HmacBankConfirmationVerifier },
    {
      provide: BANK_CONFIRMATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IBankConfirmationOptions => ({
        signingSecret: config.get('BANK_EVENT_SIGNING_SECRET', { infer: true }),
      }),
    },
    {
      provide: PAYOS_PAYOUT_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IPayosPayoutOptions => {
        const clientId = config.get('PAYOS_PAYOUT_CLIENT_ID', { infer: true });
        const apiKey = config.get('PAYOS_PAYOUT_API_KEY', { infer: true });
        const checksumKey = config.get('PAYOS_PAYOUT_CHECKSUM_KEY', { infer: true });
        return {
          credentials: clientId && apiKey && checksumKey ? { clientId, apiKey, checksumKey } : null,
          canSend: config.get('REFUND_PAYOUT_WAY', { infer: true }) === 'payos',
        };
      },
    },
    {
      provide: REFUND_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IRefundOptions => {
        const isManual = config.get('REFUND_PAYOUT_WAY', { infer: true }) === 'manual';
        return { isManual, isAutomatic: !isManual && config.get('REFUND_TO_SOURCE_AUTO', { infer: true }) };
      },
    },
    OrderRefundSource,
    RefundSourceRegistry,
    RefundCompleter,
    SourceRefundPlanner,
    PayoutRecorder,
    AutomaticPayoutSender,
    RefundToSourceHandler,
    RefundAllToSourceHandler,
    SendRefundPayoutHandler,
    CheckRefundPayoutHandler,
    CheckAllPayoutsHandler,
    ListCustomerRefundsHandler,
    PreviewRefundToSourceHandler,
    RequestRefundHandler,
    DecideRefundHandler,
    ConfirmRefundHandler,
    ConfirmManualRefundHandler,
    ListRefundsHandler,
    ListRefundsOfRecordHandler,
    RefundsFacade,
  ],
  exports: [RefundsFacade],
})
export class RefundsModule {}
