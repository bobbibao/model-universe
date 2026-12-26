import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { IActorResolver } from '#platform/auth/actor-resolver.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import type { IActiveSession } from '../application/sessions/ports/session.repository.interface.js';
import { GetActiveSessionQuery } from '../application/sessions/queries/get-active-session/get-active-session.query.js';
import { isStepUpFresh, type SessionAudience } from '../domain/sessions/session.policy.js';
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
    const backOffice = await this.findSession(request, 'admin');
    if (backOffice?.account.isBackOffice) {
      const { account, steppedUpAt } = backOffice;
      const ownerEmail = this.config.get('ADMIN_EMAIL', { infer: true });
      const stepUpSeconds = this.config.get('STEP_UP_MAX_AGE_SECONDS', { infer: true });
      return {
        userId: account.props.id,
        role: account.props.role,
        isOwner: account.isOwner(ownerEmail),
        scopes: account.grantedScopes(ownerEmail),
        hasStepUp: isStepUpFresh(steppedUpAt, new Date(), stepUpSeconds),
      };
    }
    const customer = await this.findSession(request, 'shop');
    return customer && { userId: customer.account.props.id, role: 'USER' };
  }

  private async findSession(request: Request, audience: SessionAudience): Promise<IActiveSession | null> {
    const token = this.cookies.read(request, audience);
    return token ? this.queryBus.execute(new GetActiveSessionQuery(token, audience)) : null;
  }
}
