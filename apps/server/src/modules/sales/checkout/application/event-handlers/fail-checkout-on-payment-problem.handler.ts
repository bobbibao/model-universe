import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { type PaymentProblemDetectedPayload, paymentProblemDetectedEvent } from '#events/payments.events.js';
import { FailPaidCheckoutCommand } from '../commands/fail-paid-checkout/fail-paid-checkout.command.js';

@DomainEventHandler(paymentProblemDetectedEvent)
export class FailCheckoutOnPaymentProblemHandler implements IEventHandler<PaymentProblemDetectedPayload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<PaymentProblemDetectedPayload>): Promise<void> {
    const { payable, problem, transferredVnd: amountVnd, externalReference, reason = problem } = payload;
    // Too little money leaves the checkout open: the customer can still pay with a new QR.
    if (payable.type !== 'checkout_session' || problem !== 'not_applicable') return;
    const command = new FailPaidCheckoutCommand(payable.id, { amountVnd, externalReference, reason });
    await this.inbox.once(id, 'checkout.failPaidCheckout', () => this.commandBus.execute(command));
  }
}
