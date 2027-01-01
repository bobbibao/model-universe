/** An event a use case wants to publish; build it with the `of()` of its definition in `src/events`. */
export interface INewDomainEvent<TPayload = unknown> {
  readonly type: string;
  readonly payload: TPayload;
}

/** An event as its handlers receive it. */
export interface IDomainEvent<TPayload = unknown> extends INewDomainEvent<TPayload> {
  /** Unique: the inbox and calls to outside services use it as the idempotency key. */
  readonly id: string;
  readonly occurredAt: Date;
}
