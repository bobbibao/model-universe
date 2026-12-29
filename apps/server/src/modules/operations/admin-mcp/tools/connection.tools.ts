import { Injectable, UseFilters, UseGuards } from '@nestjs/common';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { Public } from '#platform/auth/access.decorator.js';
import { McpExceptionFilter } from '../../../growth/mcp/index.js';
import { CONNECTION_SCOPES } from '../../connections/index.js';
import { connectedApplication } from '../http/connected-application.js';
import { ConnectionLimitGuard } from '../http/connection-limit.guard.js';

const connectionAnswerSchema = z.object({
  application: z.string().describe('The application this connection belongs to.'),
  scopes: z.array(z.enum(CONNECTION_SCOPES)).describe('What it may do.'),
  endsAt: z.iso.datetime().describe('When an admin has to allow it again at the latest.'),
});

/** The token is checked before any tool runs, so `@Public()` only says that there is no session of a browser. */
@Injectable()
@Public()
@UseGuards(ConnectionLimitGuard)
@UseFilters(McpExceptionFilter)
export class ConnectionTools {
  @Tool({
    name: 'get_connection',
    title: 'Check this connection',
    description: 'Says what this connection to the shop may do and when it ends. Changes nothing.',
    inputSchema: z.object({}),
    outputSchema: connectionAnswerSchema,
    annotations: { readOnlyHint: true, openWorldHint: false },
    scopes: ['products:read'],
  })
  getConnection(_input: object, { authInfo }: McpContext): z.input<typeof connectionAnswerSchema> {
    const { application, scopes, connectionExpiresAt } = connectedApplication(authInfo);
    return { application, scopes: [...scopes], endsAt: connectionExpiresAt.toISOString() };
  }
}
