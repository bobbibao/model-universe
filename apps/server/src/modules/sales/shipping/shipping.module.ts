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
import { type ISuperAiOptions, SUPERAI_OPTIONS } from './infrastructure/superai/superai-options.interface.js';
import { SuperAiGateway } from './infrastructure/superai/superai.gateway.js';
import { DeliverySetupController } from './presentation/admin/delivery-setup.controller.js';
import { ShippingController } from './presentation/customer/shipping.controller.js';
import { ShippingFacade } from './shipping.facade.js';

@Module({
  imports: [CqrsModule, SequelizeModule.forFeature([ShippingCartonModel])],
  controllers: [ShippingController, DeliverySetupController],
  providers: [
    {
      provide: SHIPPING_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): IShippingOptions => ({
        codLimitVnd: config.get('SHIPPING_COD_LIMIT_VND', { infer: true }),
      }),
    },
    {
      provide: SUPERAI_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ISuperAiOptions => ({
        token: config.get('SUPERAI_TOKEN', { infer: true }),
        baseUrl: 'https://api.superai.vn',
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
    AddressChecker,
    ParcelPricer,
    PackagePlanner,
    SaveOriginHandler,
    SaveShowroomHandler,
    SavePackingHandler,
    SaveCartonHandler,
    GetDeliverySetupHandler,
    ShippingFacade,
  ],
  exports: [ShippingFacade],
})
export class ShippingModule {}
