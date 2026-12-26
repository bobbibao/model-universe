import type { IDeliveryAddress, IRecipient } from '@mu/domain';
import { Injectable } from '@nestjs/common';
import type { AddressDto } from './dto/address.dto.js';
import { AddressesService } from './services/addresses.service.js';
import type { IDeliveryAreas } from './interfaces/delivery-areas.interface.js';

/** What other modules may use of the profile. */
@Injectable()
export class ProfileFacade {
  constructor(private readonly addresses: AddressesService) {}

  /** The last used first. */
  listAddresses(userId: number): Promise<AddressDto[]> {
    return this.addresses.list(userId);
  }

  /** `null` when the customer has no such address, also when it is somebody else's. */
  findAddress(userId: number, id: number): Promise<AddressDto | null> {
    return this.addresses.find(userId, id);
  }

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
