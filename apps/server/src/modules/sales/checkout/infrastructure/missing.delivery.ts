import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type { IDelivery } from '../application/ports/delivery.interface.js';

const noCarrier = () => new UnavailableError('Delivery by courier is not available yet.', { reason: 'NO_CARRIER' });

/** Until the shipping module exists, only orders the shop delivers by hand can be placed. */
@Injectable()
export class MissingDelivery implements IDelivery {
  readonly codLimitVnd = 0;

  findMeetingPlace(): Promise<null> {
    return Promise.resolve(null);
  }

  confirmAddress(): Promise<never> {
    return Promise.reject(noCarrier());
  }

  quote(): Promise<never> {
    return Promise.reject(noCarrier());
  }
}
