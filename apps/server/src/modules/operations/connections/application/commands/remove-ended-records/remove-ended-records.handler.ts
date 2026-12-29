import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import { RemoveEndedRecordsCommand } from './remove-ended-records.command.js';

@CommandHandler(RemoveEndedRecordsCommand)
export class RemoveEndedRecordsHandler implements ICommandHandler<RemoveEndedRecordsCommand> {
  constructor(@Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer) {}

  execute(): Promise<void> {
    return this.server.removeExpired();
  }
}
