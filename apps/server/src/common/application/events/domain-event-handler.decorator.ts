import { Injectable, type Type } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { IEventHandler } from './event-handler.interface.js';

/**
 * Subscribes the class to one domain event in the worker process. A failing handler makes the queue retry the event,
 * so the class goes through the inbox. (`@EventsHandler` of `@nestjs/cqrs` is in-memory only and not used.)
 */
export const DomainEventHandler =
  <TPayload>(event: { readonly type: string; of(payload: never): { readonly payload: TPayload } }) =>
  (target: Type<IEventHandler<TPayload>>): void => {
    Injectable()(target);
    const prototype = target.prototype as object;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'handle');
    if (!descriptor) throw new Error(`${target.name} has no handle() method.`);
    OnEvent(event.type, { suppressErrors: false })(prototype, 'handle', descriptor);
  };
