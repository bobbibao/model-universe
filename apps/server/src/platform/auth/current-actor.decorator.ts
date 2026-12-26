import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { IActor } from './actor.interface.js';
import type { IActorRequest } from './actor-request.interface.js';

/** The signed-in person, on routes with `@SignedIn()` or `@RequirePermission()`. */
export const CurrentActor = createParamDecorator((_: unknown, context: ExecutionContext): IActor => {
  const { actor } = context.switchToHttp().getRequest<IActorRequest>();
  if (!actor) throw new Error('@CurrentActor() needs a route that requires a signed-in person.');
  return actor;
});

/** On routes with `@PublicOrSignedIn()`: `null` for a guest. */
export const OptionalActor = createParamDecorator(
  (_: unknown, context: ExecutionContext): IActor | null =>
    context.switchToHttp().getRequest<IActorRequest>().actor ?? null,
);
