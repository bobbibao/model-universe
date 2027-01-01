import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { permissionRefusal } from '#platform/auth/permissions.js';
import { ForwardToAgentCommand } from '../../application/approvals/commands/forward-to-agent/forward-to-agent.command.js';

/**
 * The Agent Server as the admin site sees it: `@langchain/langgraph-sdk` uses `admin/agent/server` as its address. The
 * answers are those of the Agent Server, which documents them. Staff of the AI area only read its proposals and cases.
 */
@ApiExcludeController()
@RequirePermission('agent:read')
@Controller({ path: 'admin/agent/server', version: '1' })
export class AdminAgentServerController {
  constructor(private readonly commandBus: CommandBus) {}

  @Get('*path')
  read(
    @Param('path') path: string[],
    @CurrentActor() actor: IActor,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.forward('GET', path, actor, request, response);
  }

  @Post('*path')
  send(
    @Param('path') path: string[],
    @CurrentActor() actor: IActor,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.forward('POST', path, actor, request, response);
  }

  private async forward(
    method: 'GET' | 'POST',
    path: readonly string[],
    actor: IActor,
    request: Request,
    response: Response,
  ): Promise<void> {
    const { userId, hasStepUp = false } = actor;
    const canDecide = permissionRefusal(actor, 'agent:manage') === null;
    const left = new AbortController();
    response.on('close', () => {
      left.abort();
    });
    const [, query = ''] = request.originalUrl.split('?', 2);
    try {
      const { status, content } = await this.commandBus.execute(
        new ForwardToAgentCommand(
          { userId, hasStepUp },
          { method, path: `/${path.join('/')}`, query, body: request.body as unknown, signal: left.signal },
          canDecide,
        ),
      );
      if ('json' in content) {
        response.status(status).json(content.json);
        return;
      }
      response.writeHead(status, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        // A proxy that collects the answer would hold the events back.
        'X-Accel-Buffering': 'no',
      });
      await pipeline(Readable.fromWeb(content.events), response);
    } catch (error) {
      // Nobody listens any more, or half of the events are out already: there is no answer to give.
      if (left.signal.aborted || response.headersSent) response.destroy();
      else throw error;
    }
  }
}
