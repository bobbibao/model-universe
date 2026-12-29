import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { CONNECTION_SCOPES } from '../../connections/index.js';
import { connectedApplication } from '../http/connected-application.js';
import { AdminTools, readTool } from './admin-tools.decorator.js';

const connectionAnswerSchema = z.object({
  application: z.string().describe('The application this connection belongs to.'),
  scopes: z.array(z.enum(CONNECTION_SCOPES)).describe('What it may do.'),
  endsAt: z.iso.datetime().describe('When an admin has to allow it again at the latest.'),
});

@AdminTools()
export class ConnectionTools {
  @Tool({
    name: 'get_connection',
    title: 'Check this connection',
    description: 'Says what this connection to the shop may do and when it ends. Changes nothing.',
    inputSchema: z.object({}),
    outputSchema: connectionAnswerSchema,
    ...readTool(),
  })
  getConnection(_input: object, { authInfo }: McpContext): z.input<typeof connectionAnswerSchema> {
    const { application, scopes, connectionExpiresAt } = connectedApplication(authInfo);
    return { application, scopes: [...scopes], endsAt: connectionExpiresAt.toISOString() };
  }
}
