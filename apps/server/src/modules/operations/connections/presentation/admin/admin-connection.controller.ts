import { Body, Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { SwitchConnectionsCommand } from '../../application/commands/switch-connections/switch-connections.command.js';
import { WithdrawConnectionCommand } from '../../application/commands/withdraw-connection/withdraw-connection.command.js';
import {
  GetConnectionsQuery,
  type IConnectionsView,
} from '../../application/queries/get-connections/get-connections.query.js';
import { ConnectionsFacade } from '../../connections.facade.js';
import {
  connectionsResponseSchema,
  type SwitchConnectionsDto,
  switchConnectionsSchema,
} from '../dto/connection.dto.js';

/** Which applications work with the products of the shop. */
@ApiTags('connections')
@RequirePermission('connections:manage')
@Controller({ path: 'admin/connections', version: '1' })
export class AdminConnectionController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly connections: ConnectionsFacade,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The connected applications: all of them for the owner, their own for another admin' })
  @ApiOkResponse({ standardSchema: connectionsResponseSchema })
  async list(
    @CurrentActor() { userId, isOwner = false }: IActor,
  ): Promise<IConnectionsView & { readonly address: string }> {
    const view = await this.queryBus.execute(new GetConnectionsQuery({ userId, isOwner }));
    return { ...view, address: this.connections.resource };
  }

  @Put('switch')
  @HttpCode(204)
  @RequirePermission('connections:switch')
  @ApiOperation({ summary: 'Owner only: open the endpoint for applications, or close it with its sign-in' })
  @ApiNoContentResponse()
  change(
    @Body({ schema: switchConnectionsSchema }) { isOn, expectedVersion }: SwitchConnectionsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new SwitchConnectionsCommand({ isOn, version: expectedVersion }, userId));
  }

  @Delete(':connectionId')
  @HttpCode(204)
  @ApiOperation({ summary: 'End a connection at once, with all its tokens' })
  @ApiNoContentResponse()
  withdraw(
    @Param('connectionId', { schema: idSchema }) connectionId: number,
    @CurrentActor() { userId, isOwner = false }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new WithdrawConnectionCommand(connectionId, { userId, isOwner }));
  }
}
