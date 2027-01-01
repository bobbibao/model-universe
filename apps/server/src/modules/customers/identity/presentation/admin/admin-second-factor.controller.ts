import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ForbiddenError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ResetSecondFactorCommand } from '../../application/second-factor/commands/reset-second-factor/reset-second-factor.command.js';

@ApiTags('identity')
@Controller({ path: 'admin/users/:userId/second-factor', version: '1' })
export class AdminSecondFactorController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @RequirePermission('accounts:reset-second-factor')
  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a lost authenticator app and sign the person out everywhere' })
  @ApiNoContentResponse()
  reset(
    @Param('userId', { schema: idSchema }) userId: number,
    @CurrentActor() { userId: actorUserId, hasStepUp }: IActor,
  ): Promise<void> {
    if (!hasStepUp) throw new ForbiddenError('Enter the password again first.', { reason: 'STEP_UP_REQUIRED' });
    return this.commandBus.execute(
      new ResetSecondFactorCommand(userId, actorUserId, this.config.get('ADMIN_EMAIL', { infer: true })),
    );
  }
}
