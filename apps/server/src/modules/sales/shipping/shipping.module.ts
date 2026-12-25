import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import type { Env } from '#platform/config/env.schema.js';
import { SaveCartonHandler } from './application/commands/save-carton/save-carton.handler.js';
import { SaveOriginHandler } from './application/commands/save-origin/save-origin.handler.js';
import { SavePackingHandler } from './application/commands/save-packing/save-packing.handler.js';
import { SaveShowroomHandler } from './application/commands/save-showroom/save-showroom.handler.js';
import { CARRIER_GATEWAY } from './application/ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS } from './application/ports/delivery-settings.interface.js';
import { GEOCODER } from './application/ports/geocoder.interface.js';
import { type IShippingOptions, SHIPPING_OPTIONS } from './application/ports/shipping-options.interface.js';
import { GetDeliverySetupHandler } from './application/queries/get-delivery-setup/get-delivery-setup.handler.js';
import { AddressChecker } from './application/services/address.checker.js';
import { PackagePlanner } from './application/services/package.planner.js';
import { ParcelPricer } from './application/services/parcel.pricer.js';
import { GEOCODER_OPTIONS, type IGeocoderOptions } from './infrastructure/geocoding/geocoder-options.interface.js';
import { MapGeocoder } from './infrastructure/geocoding/map.geocoder.js';
import { SequelizeDeliverySettings } from './infrastructure/persistence/sequelize-delivery.settings.js';
import { ShippingCartonModel } from './infrastructure/persistence/shipping-carton.model.js';
import {
  type ISuperAiOptions,
  SUPERAI_OPTIONS,
  SUPERAI_URL,
} from './infrastructure/superai/superai-options.interface.js';
import { SuperAiGateway } from './infrastructure/superai/superai.gateway.js';
import { DeliverySetupController } from './presentation/admin/delivery-setup.controller.js';
import { ShippingController } from './presentation/customer/shipping.controller.js';
import { BookReadyOrdersHandler } from './application/commands/book-ready-orders/book-ready-orders.handler.js';
import { BookWaybillHandler } from './application/commands/book-waybill/book-waybill.handler.js';
import { CancelWaybillHandler } from './application/commands/cancel-waybill/cancel-waybill.handler.js';
import { CorrectShipmentHandler } from './application/commands/correct-shipment/correct-shipment.handler.js';
import { RecordCarrierNoticeHandler } from './application/commands/record-carrier-notice/record-carrier-notice.handler.js';
import { RefreshTrackingHandler } from './application/commands/refresh-tracking/refresh-tracking.handler.js';
import { RegisterWebhookHandler } from './application/commands/register-webhook/register-webhook.handler.js';
import { ReplanPackagesHandler } from './application/commands/replan-packages/replan-packages.handler.js';
import { SyncShipmentsHandler } from './application/commands/sync-shipments/sync-shipments.handler.js';
import { PlanPackagesOnOrderPlacedHandler } from './application/event-handlers/plan-packages-on-order-placed.handler.js';
import { GetOrderDeliveryHandler } from './application/queries/get-order-delivery/get-order-delivery.handler.js';
import { GetOwnShipmentsHandler } from './application/queries/get-own-shipments/get-own-shipments.handler.js';
import { QuoteWaybillHandler } from './application/queries/quote-waybill/quote-waybill.handler.js';
import { OrderWaybills } from './application/services/order.waybills.js';
import { PackagePlans } from './application/services/package.plans.js';
import { ShipmentRecorder } from './application/services/shipment.recorder.js';
import { ShipmentTracker } from './application/services/shipment.tracker.js';
import { WaybillBooker } from './application/services/waybill.booker.js';
import { WaybillCanceller } from './application/services/waybill.canceller.js';
import { WaybillQuoter } from './application/services/waybill.quoter.js';
import { PACKAGE_PLAN_REPOSITORY } from './application/ports/package-plan.repository.interface.js';
import { SHIPMENT_REPOSITORY } from './application/ports/shipment.repository.interface.js';
import { OrderPackagePlanModel } from './infrastructure/persistence/order-package-plan.model.js';
import { OrderShipmentEventModel } from './infrastructure/persistence/order-shipment-event.model.js';
import { OrderShipmentModel } from './infrastructure/persistence/order-shipment.model.js';
import { SequelizePackagePlanRepository } from './infrastructure/persistence/sequelize-package-plan.repository.js';
import { SequelizeShipmentRepository } from './infrastructure/persistence/sequelize-shipment.repository.js';
import { OrderShipmentController } from './presentation/admin/order-shipment.controller.js';
import { OwnShipmentController } from './presentation/customer/own-shipment.controller.js';
import { SuperAiWebhookController } from './presentation/webhooks/superai-webhook.controller.js';
import { ConfirmMeetingHandler } from './application/commands/confirm-meeting/confirm-meeting.handler.js';
import { HandOverOrderHandler } from './application/commands/hand-over-order/hand-over-order.handler.js';
import { ReportMissedMeetingHandler } from './application/commands/report-missed-meeting/report-missed-meeting.handler.js';
import { RequestMeetingChangeHandler } from './application/commands/request-meeting-change/request-meeting-change.handler.js';
import { MeetingKeeper } from './application/services/meeting.keeper.js';
import { OrderMeetingController } from './presentation/admin/order-meeting.controller.js';
import { OwnMeetingController } from './presentation/customer/own-meeting.controller.js';
import { PaymentsModule } from '../payments/index.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { OrdersModule } from '../orders/index.js';
import { ShippingFacade } from './shipping.facade.js';
import { PrintLabelsHandler } from './application/commands/print-labels/print-labels.handler.js';
import { LABEL_PRINTER } from './application/ports/label-printer.interface.js';
import { PRINT_BATCH_REPOSITORY } from './application/ports/print-batch.repository.interface.js';
import { FindCarrierLabelsHandler } from './application/queries/find-carrier-labels/find-carrier-labels.handler.js';
import { GetBatchListHandler } from './application/queries/get-batch-list/get-batch-list.handler.js';
import { GetLabelSheetHandler } from './application/queries/get-label-sheet/get-label-sheet.handler.js';
import { GetPrintQueueHandler } from './application/queries/get-print-queue/get-print-queue.handler.js';
import { ListPrintBatchesHandler } from './application/queries/list-print-batches/list-print-batches.handler.js';
import { ParcelLabels } from './application/services/parcel.labels.js';
import { PrintBatches } from './application/services/print.batches.js';
import { PdfLabelPrinter } from './infrastructure/labels/pdf-label.printer.js';
import { SequelizePrintBatchRepository } from './infrastructure/persistence/sequelize-print-batch.repository.js';
import { ShipmentPrintBatchModel } from './infrastructure/persistence/shipment-print-batch.model.js';
import { PrintCenterController } from './presentation/admin/print-center.controller.js';
import { SOP_CHECKLIST } from './application/ports/sop-checklist.interface.js';
import { SequelizeSopChecklist } from './infrastructure/persistence/sequelize-sop.checklist.js';

@Module({
  imports: [
    CqrsModule,
    ProductsModule,
    OrdersModule,
    PaymentsModule,
    IdentityModule,
    SequelizeModule.forFeature([
      ShippingCartonModel,
      OrderPackagePlanModel,
      OrderShipmentModel,
      OrderShipmentEventModel,
      ShipmentPrintBatchModel,
    ]),
  ],
  controllers: [
    ShippingController,
    DeliverySetupController,
    OrderShipmentController,
    PrintCenterController,
    OwnShipmentController,
    SuperAiWebhookController,
    OrderMeetingController,
    OwnMeetingController,
  ],
  providers: [
    {
      provide: SHIPPING_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IShippingOptions => {
        const webhookToken = config.get('SUPERAI_WEBHOOK_TOKEN', { infer: true });
        const address = `${config.get('SHOP_PUBLIC_URL', { infer: true })}/api/shipping/superai/webhook`;
        return {
          codLimitVnd: config.get('SHIPPING_COD_LIMIT_VND', { infer: true }),
          webhookToken,
          webhookUrl: webhookToken ? `${address}?token=${encodeURIComponent(webhookToken)}` : null,
        };
      },
    },
    {
      provide: SUPERAI_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ISuperAiOptions => ({
        token: config.get('SUPERAI_TOKEN', { infer: true }),
        previousToken: config.get('SUPERAI_PREVIOUS_TOKEN', { infer: true }),
        baseUrl: SUPERAI_URL,
        mode: config.get('SUPERAI_ORDER_MODE', { infer: true }),
      }),
    },
    {
      provide: GEOCODER_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IGeocoderOptions => ({
        openmapKey: config.get('OPENMAP_API_KEY', { infer: true }),
        openmapMapKey: config.get('OPENMAP_MAP_KEY', { infer: true }),
        photonUrl: config.get('GEOCODER_URL', { infer: true }),
      }),
    },
    { provide: CARRIER_GATEWAY, useClass: SuperAiGateway },
    { provide: GEOCODER, useClass: MapGeocoder },
    { provide: DELIVERY_SETTINGS, useClass: SequelizeDeliverySettings },
    { provide: SOP_CHECKLIST, useClass: SequelizeSopChecklist },
    { provide: SHIPMENT_REPOSITORY, useClass: SequelizeShipmentRepository },
    { provide: PRINT_BATCH_REPOSITORY, useClass: SequelizePrintBatchRepository },
    { provide: LABEL_PRINTER, useClass: PdfLabelPrinter },
    { provide: PACKAGE_PLAN_REPOSITORY, useClass: SequelizePackagePlanRepository },
    AddressChecker,
    ParcelPricer,
    PackagePlanner,
    SaveOriginHandler,
    SaveShowroomHandler,
    SavePackingHandler,
    SaveCartonHandler,
    GetDeliverySetupHandler,
    BookReadyOrdersHandler,
    BookWaybillHandler,
    CancelWaybillHandler,
    CorrectShipmentHandler,
    RecordCarrierNoticeHandler,
    RefreshTrackingHandler,
    RegisterWebhookHandler,
    ReplanPackagesHandler,
    SyncShipmentsHandler,
    PlanPackagesOnOrderPlacedHandler,
    GetOrderDeliveryHandler,
    GetOwnShipmentsHandler,
    QuoteWaybillHandler,
    RequestMeetingChangeHandler,
    ConfirmMeetingHandler,
    ReportMissedMeetingHandler,
    HandOverOrderHandler,
    PrintLabelsHandler,
    GetPrintQueueHandler,
    ListPrintBatchesHandler,
    GetLabelSheetHandler,
    GetBatchListHandler,
    FindCarrierLabelsHandler,
    MeetingKeeper,
    ParcelLabels,
    PrintBatches,
    OrderWaybills,
    PackagePlans,
    ShipmentRecorder,
    ShipmentTracker,
    WaybillBooker,
    WaybillCanceller,
    WaybillQuoter,
    ShippingFacade,
  ],
  exports: [ShippingFacade],
})
export class ShippingModule {}
