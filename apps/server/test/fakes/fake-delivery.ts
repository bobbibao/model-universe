import type { IDeliveryAddress } from '@mu/domain';
import type { IDelivery, IDeliveryQuote } from '#modules/sales/checkout/application/ports/delivery.interface.js';
import type { IMeetingPlace } from '#modules/sales/checkout/domain/meeting.policy.js';

/** A carrier that knows every area and takes `feeVnd` for any parcel. */
export class FakeDelivery implements IDelivery {
  codLimitVnd = 50_000_000;
  feeVnd = 30_000;
  meetingPlace: IMeetingPlace | null = { address: '1 Lê Lợi', city: 'Đà Nẵng', leadHours: 24 };

  findMeetingPlace(): Promise<IMeetingPlace | null> {
    return Promise.resolve(this.meetingPlace);
  }

  confirmAddress(address: IDeliveryAddress): Promise<IDeliveryAddress> {
    return Promise.resolve({ ...address, provinceName: 'Hà Nội', districtName: 'Ba Đình', communeName: 'Kim Mã' });
  }

  quote(): Promise<IDeliveryQuote> {
    return Promise.resolve({ feeVnd: this.feeVnd, carrier: { carrierName: 'Fake Express' } });
  }
}
