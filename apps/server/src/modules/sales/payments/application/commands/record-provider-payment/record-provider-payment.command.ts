import { Command } from '@nestjs/cqrs';
import type { IProviderPayment } from '../../ports/payment-gateway.interface.js';

/**
 * Money payOS confirmed, by a signed webhook or by its status API; never because the browser came back. Answers
 * whether the payment belongs to a link of this shop. Safe to repeat.
 */
export class RecordProviderPaymentCommand extends Command<boolean> {
  constructor(readonly payment: IProviderPayment) {
    super();
  }
}
