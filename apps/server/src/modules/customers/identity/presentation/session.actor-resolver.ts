import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { IActorResolver } from '#platform/auth/actor-resolver.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { GetSessionAccountQuery } from '../application/queries/get-session-account/get-session-account.query.js';
import type { Account } from '../domain/account.entity.js';
import type { SessionAudience } from '../domain/session.policy.js';
import { SessionCookies } from './session.cookies.js';

/**
 * Reads the account again for every request, so a lock, a new role or a password reset counts at once. An admin who is
 * signed in at the shop is a customer there: only a session of the admin site gives permissions.
 */
@Injectable()
export class SessionActorResolver implements IActorResolver {
  constructor(
    private readonly cookies: SessionCookies,
    private readonly queryBus: QueryBus,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async resolve(request: Request): Promise<IActor | null> {
    const backOffice = await this.findAccount(request, 'admin');
    if (backOffice && backOffice.props.role !== 'USER') {
      const ownerEmail = this.config.get('ADMIN_EMAIL', { infer: true });
      return {
        userId: backOffice.props.id,
        role: backOffice.props.role,
        isOwner: backOffice.isOwner(ownerEmail),
        scopes: backOffice.grantedScopes(ownerEmail),
      };
    }
    const customer = await this.findAccount(request, 'shop');
    return customer && { userId: customer.props.id, role: 'USER' };
  }

  private async findAccount(request: Request, audience: SessionAudience): Promise<Account | null> {
    const token = this.cookies.read(request, audience);
    return token ? this.queryBus.execute(new GetSessionAccountQuery(token, audience)) : null;
  }
}
