import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import { ConnectionRequestReader } from '../../services/connection-request.reader.js';
import { RefuseConnectionCommand } from './refuse-connection.command.js';

@CommandHandler(RefuseConnectionCommand)
export class RefuseConnectionHandler implements ICommandHandler<RefuseConnectionCommand> {
  constructor(
    private readonly requests: ConnectionRequestReader,
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
  ) {}

  async execute({ requestId, audience, browser }: RefuseConnectionCommand): Promise<string> {
    const { request } = await this.requests.read(requestId, audience, browser);
    await this.server.refuse(browser);
    return request.continueTo;
  }
}
