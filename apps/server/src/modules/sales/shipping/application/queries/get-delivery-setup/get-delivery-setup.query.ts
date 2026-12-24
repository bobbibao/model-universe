import { Query } from '@nestjs/cqrs';
import type { IShippingOrigin, IShowroom, IWarehouse } from '../../../domain/delivery-setup.js';
import type { IPackingConfig } from '../../../domain/packing/packing-config.js';
import type { IStoredCarton } from '../../ports/delivery-settings.interface.js';

export interface IDeliverySetup {
  readonly origin: IShippingOrigin | null;
  readonly showroom: IShowroom | null;
  readonly packing: IPackingConfig;
  readonly cartons: readonly IStoredCarton[];
  readonly carrier: {
    readonly isEnabled: boolean;
    readonly mode: 'live' | 'simulate';
    /** Empty as well while the carrier does not answer. */
    readonly warehouses: readonly IWarehouse[];
  };
}

/** Everything on the settings page of the delivery. */
export class GetDeliverySetupQuery extends Query<IDeliverySetup> {}
