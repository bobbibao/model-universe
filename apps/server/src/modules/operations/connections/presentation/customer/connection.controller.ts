import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { WithdrawConnectionCommand } from '../../application/commands/withdraw-connection/withdraw-connection.command.js';
import {
  GetConnectionsQuery,
  type IConnectionView,
} from '../../application/queries/get-connections/get-connections.query.js';
import { ConnectionsFacade } from '../../connections.facade.js';
import { ownConnectionsResponseSchema } from '../dto/connection.dto.js';

interface IOwnConnections {
  readonly isOn: boolean;
  readonly address: string;
  readonly connections: readonly Omit<IConnectionView, 'allowedBy' | 'blockedScopes'>[];
}

/** The applications a customer let into their account. */
@ApiTags('connections')
@SignedIn()
@Controller({ path: 'connections', version: '1' })
export class ConnectionController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly facade: ConnectionsFacade,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The applications that work with my account, such as Claude or ChatGPT' })
  @ApiOkResponse({ standardSchema: ownConnectionsResponseSchema })
  async list(@CurrentActor() { userId }: IActor): Promise<IOwnConnections> {
    const [isOn, connections] = await Promise.all([
      this.facade.isOn('shop'),
      this.queryBus.execute(new GetConnectionsQuery('shop', userId)),
    ]);
    return {
      ...{ isOn, address: this.facade.resources.shop },
      connections: connections.map(({ id, application, returnHost, scopes, createdAt, expiresAt, lastUsedAt }) => ({
        ...{ id, application, returnHost, scopes, createdAt, expiresAt, lastUsedAt },
      })),
    };
  }

  @Delete(':connectionId')
  @HttpCode(204)
  @ApiOperation({ summary: 'End an application of mine at once' })
  @ApiNoContentResponse()
  withdraw(
    @Param('connectionId', { schema: idSchema }) connectionId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new WithdrawConnectionCommand(connectionId, { userId, isOwner: false }, 'shop'));
  }
}
