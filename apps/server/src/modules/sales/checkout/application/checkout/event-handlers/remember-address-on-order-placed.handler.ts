import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { orderPlacedEvent } from '#events/orders.events.js';
import { ProfileFacade } from '../../../../../customers/profile/index.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../ports/checkout-session.repository.interface.js';

type OrderPlacedPayload = z.infer<typeof orderPlacedEvent.schema>;

/** The address of a paid checkout joins the customer's address book. */
@DomainEventHandler(orderPlacedEvent)
export class RememberAddressOnOrderPlacedHandler implements IEventHandler<OrderPlacedPayload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly profile: ProfileFacade,
  ) {}

  async handle({ id, payload }: IDomainEvent<OrderPlacedPayload>): Promise<void> {
    const session = await this.sessions.findByOrder(payload.orderId);
    const { recipient, area } = session?.props.plan ?? {};
    if (!recipient || !area) return;
    await this.inbox.once(id, 'checkout.rememberAddress', () =>
      this.profile.rememberAddress(payload.customerUserId, recipient, area),
    );
  }
}
