import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { AssignScopesCommand } from '../../application/commands/assign-scopes/assign-scopes.command.js';
import type { IPage } from '../../application/ports/account-directory.interface.js';
import { type IListedAdmin, ListAdminsQuery } from '../../application/queries/list-admins/list-admins.query.js';
import type { IAccountProps } from '../../domain/account.entity.js';
import { accountIdSchema } from '../dto/account-fields.js';
import {
  adminPageResponseSchema,
  type AssignScopesDto,
  assignScopesSchema,
  type ListAdminsDto,
  listAdminsSchema,
} from '../dto/admin-account.dto.js';
import { accountResponseSchema } from '../dto/profile.dto.js';

@ApiTags('identity')
@Controller({ path: 'admin/commerce/access', version: '1' })
export class AdminScopeController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('accounts:read')
  @ApiOperation({ summary: 'The admins with their scopes, and whether the signed-in person may assign them' })
  @ApiOkResponse({ standardSchema: adminPageResponseSchema })
  async list(
    @Query({ schema: listAdminsSchema }) page: ListAdminsDto,
    @CurrentActor() { isOwner = false }: IActor,
  ): Promise<IPage<IListedAdmin> & { readonly canAssign: boolean }> {
    return { canAssign: isOwner, ...(await this.queryBus.execute(new ListAdminsQuery(page))) };
  }

  @Post(':userId')
  @HttpCode(200)
  @RequirePermission('accounts:manage')
  @ApiOperation({ summary: 'Replace the scopes of an admin; only the shop owner may' })
  @ApiOkResponse({ standardSchema: accountResponseSchema })
  async assign(
    @Param('userId', { schema: accountIdSchema }) userId: number,
    @Body({ schema: assignScopesSchema }) { scopes, reason }: AssignScopesDto,
    @CurrentActor() { userId: actorUserId, isOwner = false }: IActor,
  ): Promise<{ readonly user: IAccountProps }> {
    const assignment = { userId, scopes, reason, actor: { userId: actorUserId, isOwner } };
    const account = await this.commandBus.execute(new AssignScopesCommand(assignment));
    return { user: account.props };
  }
}
