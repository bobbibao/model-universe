import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ChangeAccountRoleCommand } from '../../application/accounts/commands/change-account-role/change-account-role.command.js';
import { ChangeAccountStatusCommand } from '../../application/accounts/commands/change-account-status/change-account-status.command.js';
import type { IPage } from '../../application/accounts/account-directory.interface.js';
import {
  GetAccountStatsQuery,
  type IAccountStats,
} from '../../application/accounts/queries/get-account-stats/get-account-stats.query.js';
import {
  type IListedAccount,
  ListAccountsQuery,
} from '../../application/accounts/queries/list-accounts/list-accounts.query.js';
import type { IAccountProps } from '../../domain/account.entity.js';
import {
  accountPageResponseSchema,
  accountStatsResponseSchema,
  type ChangeRoleDto,
  changeRoleSchema,
  type ChangeStatusDto,
  changeStatusSchema,
  type ListAccountsDto,
  listAccountsSchema,
} from '../dto/admin-account.dto.js';
import { accountResponseSchema } from '../dto/profile.dto.js';

@ApiTags('identity')
@Controller({ path: 'admin/users', version: '1' })
export class AdminAccountController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get()
  @RequirePermission('accounts:read')
  @ApiOperation({
    summary:
      'Accounts of customers and staff, searched, filtered and sorted; purchases are null while no module knows them',
  })
  @ApiOkResponse({ standardSchema: accountPageResponseSchema })
  list(@Query({ schema: listAccountsSchema }) query: ListAccountsDto): Promise<IPage<IListedAccount>> {
    const { q, role, status, segment, ...page } = query;
    const states = new Set(status && [status].flat());
    const filter = {
      search: q,
      roles: role && [role].flat(),
      // Both or none: every account.
      isActive: states.size === 1 ? states.has('active') : undefined,
    };
    return this.queryBus.execute(new ListAccountsQuery(filter, page, segment));
  }

  @Get('stats')
  @RequirePermission('accounts:read')
  @ApiOperation({ summary: 'How many customers there are, are new, have bought and came back' })
  @ApiOkResponse({ standardSchema: accountStatsResponseSchema })
  stats(): Promise<IAccountStats> {
    return this.queryBus.execute(new GetAccountStatsQuery());
  }

  @Put(':userId/role')
  @RequirePermission('accounts:manage')
  @ApiOperation({ summary: 'Change the role of another account; removes its scopes and ends its sessions' })
  @ApiOkResponse({ standardSchema: accountResponseSchema })
  async changeRole(
    @Param('userId', { schema: idSchema }) userId: number,
    @Body({ schema: changeRoleSchema }) { role }: ChangeRoleDto,
    @CurrentActor() actor: IActor,
  ): Promise<{ readonly user: IAccountProps }> {
    const account = await this.commandBus.execute(
      new ChangeAccountRoleCommand(userId, role, actor.userId, this.ownerEmail),
    );
    return { user: account.props };
  }

  @Put(':userId/status')
  @RequirePermission('accounts:manage')
  @ApiOperation({ summary: 'Lock or unlock another account' })
  @ApiOkResponse({ standardSchema: accountResponseSchema })
  async changeStatus(
    @Param('userId', { schema: idSchema }) userId: number,
    @Body({ schema: changeStatusSchema }) { isActive }: ChangeStatusDto,
    @CurrentActor() actor: IActor,
  ): Promise<{ readonly user: IAccountProps }> {
    const account = await this.commandBus.execute(
      new ChangeAccountStatusCommand(userId, isActive, actor.userId, this.ownerEmail),
    );
    return { user: account.props };
  }

  private get ownerEmail(): string | undefined {
    return this.config.get('ADMIN_EMAIL', { infer: true });
  }
}
