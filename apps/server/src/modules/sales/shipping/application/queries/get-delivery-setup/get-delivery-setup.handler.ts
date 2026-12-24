import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../ports/carrier-gateway.interface.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../ports/delivery-settings.interface.js';
import { GetDeliverySetupQuery, type IDeliverySetup } from './get-delivery-setup.query.js';

@QueryHandler(GetDeliverySetupQuery)
export class GetDeliverySetupHandler implements IQueryHandler<GetDeliverySetupQuery> {
  constructor(
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
  ) {}

  async execute(): Promise<IDeliverySetup> {
    const { isEnabled, mode } = this.carriers;
    const [origin, showroom, packing, cartons, warehouses] = await Promise.all([
      this.settings.findOrigin(),
      this.settings.findShowroom(),
      this.settings.getPacking(),
      this.settings.listCartons(),
      // The page opens without them, so that an admin can still change the rest.
      isEnabled ? this.carriers.listWarehouses().catch(() => []) : [],
    ]);
    return { origin, showroom, packing, cartons, carrier: { isEnabled, mode, warehouses } };
  }
}
