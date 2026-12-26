import type { IDeliveryAddress } from '@mu/domain';
import type { IDeliverySettings } from '#modules/sales/shipping/application/settings/ports/delivery-settings.interface.js';
import type { IShowroom } from '#modules/sales/shipping/domain/settings/delivery-setup.js';
import { type IShippingQuote, ShippingFacade } from '#modules/sales/shipping/index.js';

const CARRIER = {
  carrierId: 10,
  carrierName: 'Fake Express',
  insuranceFeeVnd: 0,
  estimatedPickup: null,
  estimatedDelivery: null,
};

/** The real rules of a visit, and a carrier that knows every area and takes `feeVnd` for any parcel. */
export class FakeDelivery extends ShippingFacade {
  feeVnd = 30_000;
  showroom: IShowroom | null = {
    name: 'Model Universe',
    address: '1 Lê Lợi',
    city: 'Đà Nẵng',
    phone: null,
    openingHours: null,
    directions: null,
    latitude: null,
    longitude: null,
    leadHours: 24,
  };

  constructor() {
    const settings = { findShowroom: () => Promise.resolve(this.showroom) } as IDeliverySettings;
    const options = { codLimitVnd: 50_000_000, webhookUrl: null, webhookToken: undefined };
    const unused = undefined as never;
    super(options, settings, unused, unused, unused, unused, unused, unused);
  }

  override confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    return Promise.resolve({ ...address, provinceName: 'Hà Nội', districtName: 'Ba Đình', communeName: 'Kim Mã' });
  }

  override quote(): Promise<IShippingQuote> {
    const carrier = { ...CARRIER, shipmentFeeVnd: this.feeVnd, feeVnd: this.feeVnd };
    return Promise.resolve({
      feeVnd: this.feeVnd,
      carrier,
      options: [carrier],
      weightGram: 500,
      source: 'superai',
      plan: { parcels: [], packingCostVnd: 0 } as unknown as IShippingQuote['plan'],
    });
  }
}
