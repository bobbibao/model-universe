import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ForbiddenError, UnauthorizedError } from '#common/domain/errors.js';
import { type Access, ACCESS_METADATA } from './access.decorator.js';
import { ActingFor } from './acting-for.js';
import type { IActorRequest } from './actor-request.interface.js';
import { ACTOR_RESOLVER, type IActorResolver } from './actor-resolver.interface.js';
import { permissionRefusal } from './permissions.js';

/** Every route: 401 without a signed-in person, 403 without the permission or without an access decorator. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly actingFor: ActingFor,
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
    const actor = this.actingFor.recognize(request) ?? (await this.actors.resolve(request));
    if (access === 'optional') {
      if (actor) request.actor = actor;
      return true;
    }
    if (!actor) throw new UnauthorizedError('Sign in to continue.');
    const refusal = access === 'signed-in' ? null : permissionRefusal(actor, access.permission);
    if (refusal) throw refusal;
    request.actor = actor;
    return true;
  }
}
