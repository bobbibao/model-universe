import { Body, Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConflictError, ForbiddenError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { apiErrorSchema } from '#platform/http/api-error.schema.js';
import { IdentityFacade } from '../../../customers/identity/index.js';
import { ConnectionsFacade, type IApplicationAtWork } from '../../connections/index.js';
import {
  type ApplicationChangeDto,
  applicationChangeResponseSchema,
  type ApproveChangeDto,
  approveChangeSchema,
  changeIdSchema,
} from '../dto/application-change.dto.js';
import type { ApplicationChangeModel } from '../models/application-change.model.js';
import { ApplicationChangesService } from '../services/application-changes.service.js';

/** The page an application sends a person to, who enters the code of their authenticator app for one change. */
@ApiTags('connections')
@RequirePermission('connections:manage')
@Controller({ path: 'admin/connections/changes/:changeId', version: '1' })
export class AdminApplicationChangeController {
  constructor(
    private readonly changes: ApplicationChangesService,
    private readonly connections: ConnectionsFacade,
    private readonly identity: IdentityFacade,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'What an application wants to do in the name of the signed-in person' })
  @ApiOkResponse({ standardSchema: applicationChangeResponseSchema })
  async get(
    @Param('changeId', { schema: changeIdSchema }) changeId: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<ApplicationChangeDto> {
    const change = await this.changes.find(changeId, { userId });
    const by = await this.applicationOf(change);
    const summary = await this.changes.summarize(change, by);
    return {
      ...{ application: by.application, sentence: summary.sentence, asked: [...summary.asked], now: [...summary.now] },
      ...{ isDone: change.startedAt !== null, expiresAt: change.expiresAt.toISOString() },
    };
  }

  @Post('approve')
  @HttpCode(204)
  @ApiOperation({ summary: 'Do it, with a code of the authenticator app' })
  @ApiNoContentResponse()
  async approve(
    @Param('changeId', { schema: changeIdSchema }) changeId: string,
    @Body({ schema: approveChangeSchema }) { code }: ApproveChangeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    const change = await this.changes.find(changeId, { userId });
    const by = await this.applicationOf(change);
    await this.identity.useSecondFactor(userId, code);
    const { isDone, answer } = await this.changes.claimAndRun(change, by, { hasStepUp: true });
    if (isDone) return;
    const { error, reason } = apiErrorSchema.parse(answer);
    throw new ConflictError(error, reason === undefined ? {} : { reason });
  }

  @Post('refuse')
  @HttpCode(204)
  @ApiOperation({ summary: 'Do not do it' })
  @ApiNoContentResponse()
  async refuse(
    @Param('changeId', { schema: changeIdSchema }) changeId: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    await this.changes.refuse(await this.changes.find(changeId, { userId }));
  }

  private async applicationOf({ connectionId }: ApplicationChangeModel): Promise<IApplicationAtWork> {
    const application = await this.connections.find(connectionId);
    if (!application) throw new ForbiddenError('This connection has ended.', { reason: 'CONNECTION_ENDED' });
    return application;
  }
}
