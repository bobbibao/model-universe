import type { z } from 'zod';
import type { INewDomainEvent } from '../common/application/events/domain-event.interface.js';

export interface IEventDefinition<TSchema extends z.ZodType> {
  readonly type: string;
  readonly schema: TSchema;
  /** A validated event, ready for `IEventPublisher.publish()`. */
  of(payload: z.input<TSchema>): INewDomainEvent<z.output<TSchema>>;
}

/** `type` is `<module>.<PastTense>.v<n>`; a breaking change of the payload is a new version beside the old one. */
export const defineEvent = <TSchema extends z.ZodType>(type: string, schema: TSchema): IEventDefinition<TSchema> => ({
  type,
  schema,
  of: (payload) => ({ type, payload: schema.parse(payload) }),
});
