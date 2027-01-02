import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import { ALERT_KINDS, type AlertKind, SHARED_KINDS } from '../../domain/alert.policy.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../announcements/notification-options.interface.js';

/**
 * Who is told about the shop's own machinery: errors, the agent, the ads, reconciliation. That is the main admin alone,
 * or everybody while the shop has no main admin who can sign in, because a failure must reach somebody.
 */
@Injectable()
export class SystemReadersService {
  private readonly ownerEmail: string | undefined;

  constructor(
    @Inject(NOTIFICATION_OPTIONS) { ownerEmail }: INotificationOptions,
    private readonly identity: IdentityFacade,
  ) {
    this.ownerEmail = ownerEmail;
  }

  async emails(unit: ITransaction): Promise<string[]> {
    const admins = await this.identity.listAdmins(unit);
    const owner = admins.find(({ email }) => email === this.ownerEmail);
    return (owner ? [owner] : admins).map(({ email }) => email);
  }

  /** What this person finds on the bell and in the list of alerts. */
  async kindsFor(userId: number): Promise<readonly AlertKind[]> {
    const owner = (await this.identity.listAdmins()).find(({ email }) => email === this.ownerEmail);
    return !owner || owner.id === userId ? ALERT_KINDS : SHARED_KINDS;
  }
}
