import { Injectable } from '@nestjs/common';
import { OutboxInbox } from '@nestjs/outbox';
import type { IInbox } from '../../common/application/events/inbox.interface.js';

@Injectable()
export class EventInbox implements IInbox {
  constructor(private readonly inbox: OutboxInbox) {}

  async once(eventId: string, handlerName: string, work: () => Promise<unknown>): Promise<void> {
    await this.inbox.process(handlerName, eventId, work);
  }
}
