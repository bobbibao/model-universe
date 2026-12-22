import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ForbiddenError } from '../../common/domain/errors/forbidden.error.js';
import { UnauthorizedError } from '../../common/domain/errors/unauthorized.error.js';
import { type Access, ACCESS_METADATA } from './access.decorator.js';
import type { IActorRequest } from './actor-request.interface.js';
import { ACTOR_RESOLVER, type IActorResolver } from './actor-resolver.interface.js';
import { hasPermission } from './permissions.js';

/** Every route: 401 without a signed-in person, 403 without the permission or without an access decorator. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ACTOR_RESOLVER) private readonly actors: IActorResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (access === 'public') return true;
    if (!access) throw new ForbiddenError('This route has no access rule.');

    const request = context.switchToHttp().getRequest<IActorRequest>();
    const actor = await this.actors.resolve(request);
    if (!actor) throw new UnauthorizedError('Sign in to continue.');
    if (access !== 'signed-in' && !hasPermission(actor.role, access.permission)) {
      throw new ForbiddenError('You are not permitted to perform this action.');
    }
    request.actor = actor;
    return true;
  }
}
