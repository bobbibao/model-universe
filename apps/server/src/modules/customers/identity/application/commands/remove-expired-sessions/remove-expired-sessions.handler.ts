import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../ports/session.repository.interface.js';
import { RemoveExpiredSessionsCommand } from './remove-expired-sessions.command.js';

@CommandHandler(RemoveExpiredSessionsCommand)
export class RemoveExpiredSessionsHandler implements ICommandHandler<RemoveExpiredSessionsCommand> {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  execute(): Promise<void> {
    return this.sessions.removeExpired();
  }
}
