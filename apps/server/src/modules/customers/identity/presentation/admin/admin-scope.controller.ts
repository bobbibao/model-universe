import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AssignScopesCommand } from '../../application/accounts/commands/assign-scopes/assign-scopes.command.js';
import type { IPage } from '../../application/accounts/account-directory.interface.js';
import {
  type IListedAdmin,
  ListAdminsQuery,
} from '../../application/accounts/queries/list-admins/list-admins.query.js';
import type { IAccountProps } from '../../domain/account.entity.js';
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
  @ApiOperation({
    summary: 'Who works at the shop, and where',
  })
  @ApiOkResponse({ standardSchema: adminPageResponseSchema })
  list(@Query({ schema: listAdminsSchema }) page: ListAdminsDto): Promise<IPage<IListedAdmin>> {
    return this.queryBus.execute(new ListAdminsQuery(page));
  }

  @Post(':userId')
  @HttpCode(200)
  @RequirePermission('accounts:assign-scopes')
  @ApiOperation({ summary: 'Replace the areas a member of staff works in' })
  @ApiOkResponse({ standardSchema: accountResponseSchema })
  async assign(
    @Param('userId', { schema: idSchema }) userId: number,
    @Body({ schema: assignScopesSchema }) { scopes, reason }: AssignScopesDto,
    @CurrentActor() { userId: assignedByUserId }: IActor,
  ): Promise<{ readonly user: IAccountProps }> {
    const account = await this.commandBus.execute(
      new AssignScopesCommand({ userId, scopes, reason, assignedByUserId }),
    );
    return { user: account.props };
  }
}
