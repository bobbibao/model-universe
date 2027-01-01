import { Body, Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ChangeScopesCommand } from '../../application/commands/change-scopes/change-scopes.command.js';
import { SwitchConnectionsCommand } from '../../application/commands/switch-connections/switch-connections.command.js';
import { WithdrawConnectionCommand } from '../../application/commands/withdraw-connection/withdraw-connection.command.js';
import {
  GetConnectionsQuery,
  type IConnectionView,
} from '../../application/queries/get-connections/get-connections.query.js';
import {
  GetConnectionSettingsQuery,
  type IConnectionSettings,
} from '../../application/queries/get-connection-settings/get-connection-settings.query.js';
import { ConnectionsFacade } from '../../connections.facade.js';
import {
  type ChangeScopesDto,
  changeScopesSchema,
  connectionsResponseSchema,
  type SwitchConnectionsDto,
  switchConnectionsSchema,
} from '../dto/connection.dto.js';

interface IConnectionsOfAdmins extends IConnectionSettings {
  readonly address: string;
  readonly connections: readonly IConnectionView[];
}

/** Which applications work in the name of admins, and what the owner opened. */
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
  @ApiOperation({ summary: 'The applications of admins: all of them for the owner, their own for another admin' })
  @ApiOkResponse({ standardSchema: connectionsResponseSchema })
  async list(@CurrentActor() { userId, isOwner = false }: IActor): Promise<IConnectionsOfAdmins> {
    const [settings, connections] = await Promise.all([
      this.queryBus.execute(new GetConnectionSettingsQuery()),
      this.queryBus.execute(new GetConnectionsQuery('admin', isOwner ? undefined : userId)),
    ]);
    return { ...settings, address: this.connections.resources.admin, connections };
  }

  @Put('switch')
  @HttpCode(204)
  @RequirePermission('connections:switch')
  @ApiOperation({ summary: 'Owner only: open the applications of admins or of customers, or close them at once' })
  @ApiNoContentResponse()
  change(
    @Body({ schema: switchConnectionsSchema }) { expectedVersion, ...wanted }: SwitchConnectionsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new SwitchConnectionsCommand({ ...wanted, version: expectedVersion }, userId));
  }

  @Delete(':connectionId')
  @HttpCode(204)
  @ApiOperation({ summary: 'End a connection at once, with all its tokens' })
  @ApiNoContentResponse()
  withdraw(
    @Param('connectionId', { schema: idSchema }) connectionId: number,
    @CurrentActor() { userId, isOwner = false }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new WithdrawConnectionCommand(connectionId, { userId, isOwner }, 'admin'));
  }

  @Put(':connectionId/scopes')
  @HttpCode(204)
  @ApiOperation({ summary: 'Block parts of what a connection may do, or open them again, which needs the password' })
  @ApiNoContentResponse()
  changeScopes(
    @Param('connectionId', { schema: idSchema }) connectionId: number,
    @Body({ schema: changeScopesSchema }) { scopes, expectedScopes }: ChangeScopesDto,
    @CurrentActor() { userId, isOwner = false, hasStepUp = false }: IActor,
  ): Promise<void> {
    const actor = { userId, isOwner, hasStepUp };
    return this.commandBus.execute(new ChangeScopesCommand(connectionId, scopes, expectedScopes, actor));
  }
}
