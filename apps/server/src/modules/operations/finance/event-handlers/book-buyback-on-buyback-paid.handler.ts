import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { buybackPaidEvent } from '#events/trade-in.events.js';
import { ExpensesService } from '../services/expenses.service.js';

type Payload = z.infer<typeof buybackPaidEvent.schema>;

/** Money paid for a unit of a customer is a purchase: nobody has to type it again. */
@DomainEventHandler(buybackPaidEvent)
export class BookBuybackOnBuybackPaidHandler implements IEventHandler<Payload> {
  constructor(private readonly expenses: ExpensesService) {}

  async handle({ payload: { paidAt, ...payment } }: IDomainEvent<Payload>): Promise<void> {
    await this.expenses.bookBuyback({ ...payment, paidAt: new Date(paidAt) });
  }
}
