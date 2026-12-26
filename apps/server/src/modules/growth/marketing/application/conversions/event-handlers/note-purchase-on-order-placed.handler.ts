import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderPlacedEvent } from '#events/orders.events.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import { conversionEvent, type IPurchase } from '../../../domain/conversions/conversion.js';
import { CONVERSION_ACCOUNTS, type ConversionAccounts } from '../ports/conversion-account.interface.js';
import {
  CONVERSION_REPOSITORY,
  type IConversion,
  type IConversionRepository,
} from '../ports/conversion.repository.interface.js';

type OrderPlacedPayload = z.infer<typeof orderPlacedEvent.schema>;

/** Notes what each connected ad platform may hear of an order. The marketing job sends it: an order waits for nobody. */
@DomainEventHandler(orderPlacedEvent)
export class NotePurchaseOnOrderPlacedHandler implements IEventHandler<OrderPlacedPayload> {
  constructor(
    @Inject(CONVERSION_ACCOUNTS) private readonly accounts: ConversionAccounts,
    @Inject(CONVERSION_REPOSITORY) private readonly conversions: IConversionRepository,
    private readonly orders: OrdersFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async handle({ payload: { orderId, customerUserId } }: IDomainEvent<OrderPlacedPayload>): Promise<void> {
    if (this.accounts.size === 0) return;
    const order = await this.orders.findPurchase(orderId);
    if (!order) return;
    const { phone, hasMarketingConsent, ...facts } = order;
    const buyer = hasMarketingConsent ? { email: await this.identity.findEmail(customerUserId), phone } : null;
    const purchase = { ...facts, orderId, buyer };
    const conversions = [...this.accounts].map(([platform, { mode }]): IConversion => {
      const event = conversionEvent(platform, purchase satisfies IPurchase);
      if (event === null) return { orderId, platform, status: 'skipped', event: {} };
      return { orderId, platform, status: mode === 'fake' ? 'fake' : 'waiting', event };
    });
    await this.conversions.add(conversions);
  }
}
