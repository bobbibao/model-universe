import type { IDomainEvent } from './domain-event.interface.js';

export interface IEventHandler<TPayload> {
  handle(event: IDomainEvent<TPayload>): Promise<void>;
}
