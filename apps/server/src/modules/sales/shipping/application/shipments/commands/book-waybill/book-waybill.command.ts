import { Command } from '@nestjs/cqrs';
import type { IBookingWish } from '../../services/waybill.booker.js';

/** Staff send one parcel off; an order nobody confirmed yet is confirmed with it. */
export class BookWaybillCommand extends Command<void> {
  constructor(readonly wish: IBookingWish & { readonly staffUserId: number }) {
    super();
  }
}
