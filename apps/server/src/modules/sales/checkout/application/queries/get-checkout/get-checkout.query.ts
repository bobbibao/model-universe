import { Query } from '@nestjs/cqrs';
import type { ICheckoutView } from '../checkout.view.js';

/** The customer's own checkout, up to date: the page asks again and again until it is paid. */
export class GetCheckoutQuery extends Query<ICheckoutView> {
  constructor(
    readonly id: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
