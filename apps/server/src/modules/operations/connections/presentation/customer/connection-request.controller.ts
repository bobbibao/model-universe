import { Body, Controller, Get, Header, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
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
  ownConnectionRequestResponseSchema,
  requestIdSchema,
} from '../dto/connection.dto.js';

/** The consent of a customer. A request can only be answered in the browser in which the application asked. */
@ApiTags('connections')
@SignedIn()
@Controller({ path: 'connections/requests/:requestId', version: '1' })
export class ConnectionRequestController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly identity: IdentityFacade,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Which application asks for what of my account, and where the answer goes' })
  @ApiOkResponse({ standardSchema: ownConnectionRequestResponseSchema })
  async get(
    @Param('requestId', { schema: requestIdSchema }) requestId: string,
    @CurrentActor() { userId }: IActor,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IConnectionRequestView & { readonly account: string }> {
    const view = await this.queryBus.execute(new GetConnectionRequestQuery(requestId, 'shop', { request, response }));
    return { ...view, account: (await this.identity.findEmail(userId)) ?? '' };
  }

  @Post('allow')
  @HttpCode(200)
  @ApiOperation({ summary: 'Let the application into my account, with what it asked for or less' })
  @ApiOkResponse({ standardSchema: answeredRequestResponseSchema })
  async allow(
    @Param('requestId', { schema: requestIdSchema }) requestId: string,
    @Body({ schema: allowConnectionSchema }) { scopes }: AllowConnectionDto,
    @CurrentActor() { userId }: IActor,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ readonly continueTo: string }> {
    const command = new AllowConnectionCommand(requestId, 'shop', scopes, userId, { request, response });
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
  ): Promise<{ readonly continueTo: string }> {
    const command = new RefuseConnectionCommand(requestId, 'shop', { request, response });
    return { continueTo: await this.commandBus.execute(command) };
  }
}
