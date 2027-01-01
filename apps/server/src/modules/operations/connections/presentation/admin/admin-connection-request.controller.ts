import { Body, Controller, Get, Header, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ForbiddenError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { AllowConnectionCommand } from '../../application/commands/allow-connection/allow-connection.command.js';
import { RefuseConnectionCommand } from '../../application/commands/refuse-connection/refuse-connection.command.js';
import {
  GetConnectionRequestQuery,
  type IConnectionRequestView,
} from '../../application/queries/get-connection-request/get-connection-request.query.js';
import {
  type AllowConnectionDto,
  allowConnectionSchema,
  answeredRequestResponseSchema,
  connectionRequestResponseSchema,
  requestIdSchema,
} from '../dto/connection.dto.js';

interface IAnsweredRequest {
  readonly continueTo: string;
}

/** The consent of an admin. A request can only be answered in the browser in which the application asked. */
@ApiTags('connections')
@RequirePermission('connections:manage')
@Controller({ path: 'admin/connections/requests/:requestId', version: '1' })
export class AdminConnectionRequestController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Which application asks for what, and where the answer goes' })
  @ApiOkResponse({ standardSchema: connectionRequestResponseSchema })
  get(
    @Param('requestId', { schema: requestIdSchema }) requestId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IConnectionRequestView> {
    return this.queryBus.execute(new GetConnectionRequestQuery(requestId, 'admin', { request, response }));
  }

  @Post('allow')
  @HttpCode(200)
  @ApiOperation({ summary: 'Let the application in, with what it asked for or less; needs the password again' })
  @ApiOkResponse({ standardSchema: answeredRequestResponseSchema })
  async allow(
    @Param('requestId', { schema: requestIdSchema }) requestId: string,
    @Body({ schema: allowConnectionSchema }) { scopes }: AllowConnectionDto,
    @CurrentActor() { userId, hasStepUp }: IActor,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IAnsweredRequest> {
    if (!hasStepUp) throw new ForbiddenError('Enter the password again first.', { reason: 'STEP_UP_REQUIRED' });
    const command = new AllowConnectionCommand(requestId, 'admin', scopes, userId, { request, response });
    return { continueTo: await this.commandBus.execute(command) };
  }

  @Post('refuse')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the application away' })
  @ApiOkResponse({ standardSchema: answeredRequestResponseSchema })
  async refuse(
    @Param('requestId', { schema: requestIdSchema }) requestId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IAnsweredRequest> {
    return {
      continueTo: await this.commandBus.execute(new RefuseConnectionCommand(requestId, 'admin', { request, response })),
    };
  }
}
