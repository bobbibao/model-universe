import type { IDeliveryAddress } from '@mu/domain';
import type { IShippingQuote, ShippingFacade } from '#modules/sales/shipping/index.js';

const CARRIER = {
  carrierId: 10,
  carrierName: 'Fake Express',
  insuranceFeeVnd: 0,
  estimatedPickup: null,
  estimatedDelivery: null,
};

/** A carrier that knows every area and takes `feeVnd` for any parcel. */
export class FakeDelivery implements Pick<ShippingFacade, 'codLimitVnd' | 'confirmAddress' | 'findShowroom' | 'quote'> {
  codLimitVnd = 50_000_000;
  feeVnd = 30_000;
  showroom: Awaited<ReturnType<ShippingFacade['findShowroom']>> = {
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

  findShowroom() {
    return Promise.resolve(this.showroom);
  }

  confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    return Promise.resolve({ ...address, provinceName: 'Hà Nội', districtName: 'Ba Đình', communeName: 'Kim Mã' });
  }

  quote(): Promise<IShippingQuote> {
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
