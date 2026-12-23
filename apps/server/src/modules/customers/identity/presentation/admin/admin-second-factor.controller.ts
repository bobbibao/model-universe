import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ForbiddenError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { ResetSecondFactorCommand } from '../../application/commands/reset-second-factor/reset-second-factor.command.js';
import { type AccountIdDto, accountIdSchema } from '../dto/account-fields.js';

@ApiTags('identity')
@Controller({ path: 'admin/users/:id/second-factor', version: '1' })
export class AdminSecondFactorController {
  constructor(private readonly commandBus: CommandBus) {}

  @RequirePermission('accounts:manage')
  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Owner only: remove a lost authenticator app and sign the person out everywhere' })
  @ApiNoContentResponse()
  reset(
    @Param({ schema: accountIdSchema }) { id }: AccountIdDto,
    @CurrentActor() { isOwner, hasStepUp }: IActor,
  ): Promise<void> {
    if (!isOwner) throw new ForbiddenError('Only the shop owner may do this.', { reason: 'OWNER_REQUIRED' });
    if (!hasStepUp) throw new ForbiddenError('Enter the password again first.', { reason: 'STEP_UP_REQUIRED' });
    return this.commandBus.execute(new ResetSecondFactorCommand(id));
  }
}
