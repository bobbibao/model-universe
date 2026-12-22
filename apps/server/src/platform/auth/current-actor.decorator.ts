import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { IActor } from './actor.interface.js';

/** The signed-in person; the guard put them on the request. */
export const CurrentActor = createParamDecorator(
  (_: unknown, context: ExecutionContext): IActor | undefined =>
    context.switchToHttp().getRequest<{ readonly actor?: IActor }>().actor,
);
