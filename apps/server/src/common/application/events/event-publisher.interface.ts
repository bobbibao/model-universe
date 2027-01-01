import type { INewDomainEvent } from './domain-event.interface.js';
import type { ITransaction } from '../unit-of-work.interface.js';

export interface IEventPublisher {
  /** Stores the events in the transaction of the change they describe; the worker delivers them after it commits. */
  publish(events: readonly INewDomainEvent[], options: { readonly transaction: ITransaction }): Promise<void>;
}

export const EVENT_PUBLISHER = Symbol('EVENT_PUBLISHER');
