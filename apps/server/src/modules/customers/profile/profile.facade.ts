import type { IDeliveryAddress, IRecipient } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import { AddressesService } from './addresses.service.js';
import type { IDeliveryAreas } from './delivery-areas.interface.js';

/** What other modules may use of the profile. */
@Injectable()
export class ProfileFacade {
  constructor(private readonly addresses: AddressesService) {}

  /**
   * After an order is paid: its address joins the address book, or moves to the top of it. Safe to call twice. Call it
   * after the transaction of the order, which must not fail because of the address book.
   */
  rememberAddress(
    userId: number,
    contact: Pick<IRecipient, 'recipientName' | 'phone'>,
    delivery: IDeliveryAddress,
  ): Promise<void> {
    return this.addresses.remember(userId, contact, delivery);
  }

  /** `shipping` calls this at startup: it knows the areas of the courier. */
  confirmAreasWith(areas: IDeliveryAreas): void {
    this.addresses.confirmAreasWith(areas);
  }
}
