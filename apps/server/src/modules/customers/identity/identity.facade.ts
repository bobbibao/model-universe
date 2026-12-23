import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RemoveExpiredSessionsCommand } from './application/commands/remove-expired-sessions/remove-expired-sessions.command.js';

/** What other modules and the worker may ask of identity. */
@Injectable()
export class IdentityFacade {
  constructor(private readonly commandBus: CommandBus) {}

  /** The hourly clean-up. */
  removeExpiredSessions(): Promise<void> {
    return this.commandBus.execute(new RemoveExpiredSessionsCommand());
  }
}
